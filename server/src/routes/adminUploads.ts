import crypto from "crypto";
import { Router } from "express";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { events, photoFaces, photos, studios } from "../db/schema";
import { requireAdmin, type AuthenticatedRequest } from "../middleware/requireAdmin";
import { checkAndSendQuotaAlert } from "../services/quotaAlerts";
import {
  createPresignedGetUrl,
  createPresignedPutUrl,
  deleteR2Objects,
  headR2Object,
  isR2Configured,
} from "../lib/r2";
import { sanitizeFilename } from "../lib/sanitize";

const MAX_OBJECT_BYTES = 15 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set(["image/webp", "image/jpeg"]);

const router = Router();
router.use(requireAdmin);

const presignBatchSchema = z.object({
  folderId: z.string().uuid().nullable().optional(),
  files: z
    .array(
      z.object({
        clientId: z.string().min(1),
        filename: z.string().min(1).max(500),
        fileSizeBytes: z.number().int().nonnegative(),
        lastModifiedMs: z.number().int().nonnegative(),
        contentType: z.enum(["image/webp", "image/jpeg"]),
      })
    )
    .min(1)
    .max(50),
});

const confirmBatchSchema = z.object({
  photos: z
    .array(
      z.object({
        id: z.string().uuid(),
        folderId: z.string().uuid().nullable().optional(),
        originalFilename: z.string().min(1).max(500),
        thumbKey: z.string().min(1),
        previewKey: z.string().min(1),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
        blurhash: z.string().min(6).max(120),
        fileSizeBytes: z.number().int().nonnegative(),
        lastModifiedMs: z.number().int().nonnegative(),
      })
    )
    .min(1)
    .max(50),
});

router.post("/:id/uploads/presign", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const parsed = presignBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid batch" });
    return;
  }

  if (!isR2Configured()) {
    res.status(503).json({
      error: "Cloudflare R2 credentials are not configured on the server",
    });
    return;
  }

  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, studioId)))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  // Enforce studio storage quota
  const [studio] = await db
    .select({
      storageUsedBytes: studios.storageUsedBytes,
      storageLimitBytes: studios.storageLimitBytes,
    })
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);

  const incomingBytes = parsed.data.files.reduce((sum, f) => sum + f.fileSizeBytes, 0);
  if (studio && studio.storageUsedBytes + incomingBytes > studio.storageLimitBytes) {
    res.status(402).json({
      error: "Storage quota exceeded. Please upgrade your studio plan to upload more photos.",
      storageUsedBytes: studio.storageUsedBytes,
      storageLimitBytes: studio.storageLimitBytes,
    });
    return;
  }

  const folderId = parsed.data.folderId ?? null;
  const cleanFiles = parsed.data.files.map((f) => ({
    ...f,
    cleanName: sanitizeFilename(f.filename),
  }));
  if (cleanFiles.some((f) => !f.cleanName)) {
    res.status(400).json({
      error: "Unsafe filename detected. Only letters, numbers, dots, spaces, underscores, and hyphens are allowed.",
    });
    return;
  }

  const filenames = Array.from(new Set(cleanFiles.map((f) => f.cleanName!)));

  // Fetch existing photos in this event+folder matching these filenames for (filename, size, mtime) dedupe
  const existingRows = await db
    .select({
      originalFilename: photos.originalFilename,
      fileSizeBytes: photos.fileSizeBytes,
      lastModifiedMs: photos.lastModifiedMs,
    })
    .from(photos)
    .where(
      and(
        eq(photos.eventId, eventId),
        folderId ? eq(photos.folderId, folderId) : isNull(photos.folderId),
        inArray(photos.originalFilename, filenames)
      )
    );

  const existingSet = new Set(
    existingRows.map(
      (r) => `${r.originalFilename}::${r.fileSizeBytes}::${r.lastModifiedMs}`
    )
  );

  const results = await Promise.all(
    cleanFiles.map(async (file) => {
      const safeFilename = file.cleanName!;
      const identityKey = `${safeFilename}::${file.fileSizeBytes}::${file.lastModifiedMs}`;
      if (existingSet.has(identityKey)) {
        return {
          clientId: file.clientId,
          duplicate: true,
        };
      }

      const photoId = crypto.randomUUID();
      const ext = file.contentType === "image/jpeg" ? "jpg" : "webp";
      const thumbKey = `studios/${studioId}/events/${eventId}/thumbs/${photoId}.${ext}`;
      const previewKey = `studios/${studioId}/events/${eventId}/previews/${photoId}.${ext}`;

      const [thumbUploadUrl, previewUploadUrl] = await Promise.all([
        createPresignedPutUrl(thumbKey, file.contentType, 300),
        createPresignedPutUrl(previewKey, file.contentType, 300),
      ]);

      return {
        clientId: file.clientId,
        duplicate: false,
        photoId,
        thumbKey,
        previewKey,
        thumbUploadUrl,
        previewUploadUrl,
      };
    })
  );

  res.json({ items: results });
});

router.post("/:id/uploads/confirm", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const parsed = confirmBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid confirm payload" });
    return;
  }

  const [event] = await db
    .select({ id: events.id, status: events.status })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, studioId)))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  // Sanitize filenames and verify object keys belong to this studio + event
  const expectedPrefix = `studios/${studioId}/events/${eventId}/`;
  const verifiedRows: Array<{
    id: string;
    studioId: string;
    eventId: string;
    folderId: string | null;
    originalFilename: string;
    thumbKey: string;
    previewKey: string;
    width: number;
    height: number;
    blurhash: string;
    fileSizeBytes: number;
    lastModifiedMs: number;
    status: "ready";
  }> = [];
  const allKeysInBatch: string[] = [];

  for (const p of parsed.data.photos) {
    const cleanName = sanitizeFilename(p.originalFilename);
    if (
      !cleanName ||
      !p.thumbKey.startsWith(expectedPrefix) ||
      !p.previewKey.startsWith(expectedPrefix)
    ) {
      res.status(400).json({ error: "Invalid filename or R2 key prefix" });
      return;
    }
    allKeysInBatch.push(p.thumbKey, p.previewKey);

    let actualBytes = p.fileSizeBytes;
    if (isR2Configured()) {
      const [thumbMeta, previewMeta] = await Promise.all([
        headR2Object(p.thumbKey),
        headR2Object(p.previewKey),
      ]);

      if (
        !thumbMeta ||
        !previewMeta ||
        !ALLOWED_UPLOAD_TYPES.has(thumbMeta.contentType || "") ||
        !ALLOWED_UPLOAD_TYPES.has(previewMeta.contentType || "") ||
        thumbMeta.contentLength > MAX_OBJECT_BYTES ||
        previewMeta.contentLength > MAX_OBJECT_BYTES
      ) {
        await deleteR2Objects([p.thumbKey, p.previewKey]).catch(() => {});
        res.status(400).json({
          error: "Uploaded media failed server-side R2 verification and was removed",
        });
        return;
      }
      actualBytes = thumbMeta.contentLength + previewMeta.contentLength;
    }

    verifiedRows.push({
      id: p.id,
      studioId,
      eventId,
      folderId: p.folderId ?? null,
      originalFilename: cleanName,
      thumbKey: p.thumbKey,
      previewKey: p.previewKey,
      width: p.width,
      height: p.height,
      blurhash: p.blurhash,
      fileSizeBytes: actualBytes,
      lastModifiedMs: p.lastModifiedMs,
      status: "ready" as const,
    });
  }

  const addedBytes = verifiedRows.reduce((sum, p) => sum + (p.fileSizeBytes || 0), 0);

  // Re-check studio quota using actual R2 ContentLength bytes
  const [studio] = await db
    .select({
      storageUsedBytes: studios.storageUsedBytes,
      storageLimitBytes: studios.storageLimitBytes,
    })
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);

  if (studio && studio.storageUsedBytes + addedBytes > studio.storageLimitBytes) {
    if (isR2Configured() && allKeysInBatch.length > 0) {
      await deleteR2Objects(allKeysInBatch).catch(() => {});
    }
    res.status(402).json({
      error: "Storage quota exceeded. Uploaded objects were removed.",
    });
    return;
  }

  await db.insert(photos).values(verifiedRows).onConflictDoNothing();

  if (addedBytes > 0) {
    await db
      .update(studios)
      .set({ storageUsedBytes: sql`${studios.storageUsedBytes} + ${addedBytes}` })
      .where(eq(studios.id, studioId));
  }

  if (event.status === "draft") {
    await db
      .update(events)
      .set({ status: "ready", updatedAt: new Date() })
      .where(eq(events.id, eventId));
  }

  res.status(201).json({ confirmed: verifiedRows.length });
});

router.get("/:id/photos", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const folderId = req.query.folderId ? String(req.query.folderId) : null;
  const unindexedOnly = req.query.unindexedOnly === "true";
  const limit = Math.min(Number(req.query.limit || 100), 200);
  const offset = Math.max(Number(req.query.offset || 0), 0);

  const conditions = [eq(photos.eventId, eventId), eq(photos.studioId, studioId)];
  if (folderId) conditions.push(eq(photos.folderId, folderId));
  if (unindexedOnly) conditions.push(eq(photos.faceIndexed, false));
  const whereClause = and(...conditions);

  const items = await db
    .select({
      id: photos.id,
      eventId: photos.eventId,
      folderId: photos.folderId,
      originalFilename: photos.originalFilename,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      width: photos.width,
      height: photos.height,
      blurhash: photos.blurhash,
      fileSizeBytes: photos.fileSizeBytes,
      status: photos.status,
      createdAt: photos.createdAt,
    })
    .from(photos)
    .where(whereClause)
    .orderBy(desc(photos.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({ photos: items });
});

router.delete("/:id/photos/:photoId", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const photoId = String(req.params.photoId);

  const [deleted] = await db
    .delete(photos)
    .where(and(eq(photos.id, photoId), eq(photos.eventId, eventId), eq(photos.studioId, studioId)))
    .returning({
      id: photos.id,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      fileSizeBytes: photos.fileSizeBytes,
    });

  if (!deleted) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }

  if (deleted.fileSizeBytes > 0) {
    await db
      .update(studios)
      .set({
        storageUsedBytes: sql`GREATEST(0, ${studios.storageUsedBytes} - ${deleted.fileSizeBytes})`,
      })
      .where(eq(studios.id, studioId));
  }

  await deleteR2Objects([deleted.thumbKey, deleted.previewKey]);

  res.json({ ok: true });
});

const facesBatchSchema = z.object({
  entries: z
    .array(
      z.object({
        photoId: z.string().uuid(),
        descriptors: z.array(z.array(z.number()).length(512)).max(30),
      })
    )
    .max(50),
});

router.post("/:id/faces", async (req, res) => {
  const eventId = String(req.params.id);
  const parsed = facesBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid face descriptors payload" });
    return;
  }

  const photoIds = parsed.data.entries.map((e) => e.photoId);
  const rows: Array<{ eventId: string; photoId: string; descriptor: number[] }> = [];
  for (const entry of parsed.data.entries) {
    for (const descVec of entry.descriptors) {
      rows.push({ eventId, photoId: entry.photoId, descriptor: descVec });
    }
  }

  await db.transaction(async (tx) => {
    if (photoIds.length > 0) {
      await tx
        .delete(photoFaces)
        .where(and(eq(photoFaces.eventId, eventId), inArray(photoFaces.photoId, photoIds)));

      if (rows.length > 0) {
        await tx.insert(photoFaces).values(rows);
      }

      await tx
        .update(photos)
        .set({ faceIndexed: true })
        .where(and(eq(photos.eventId, eventId), inArray(photos.id, photoIds)));
    }
  });

  res.json({ indexedFaces: rows.length, indexedPhotos: photoIds.length });
});

router.post("/:id/index-faces", async (req, res) => {
  const eventId = String(req.params.id);
  const faceServiceUrl = process.env.FACE_SERVICE_URL;
  if (!faceServiceUrl) {
    res.status(503).json({
      error: "Face recognition service (FACE_SERVICE_URL) is not configured on the server",
    });
    return;
  }

  const eventPhotos = await db
    .select({ id: photos.id, previewKey: photos.previewKey })
    .from(photos)
    .where(eq(photos.eventId, eventId));

  if (eventPhotos.length === 0) {
    res.json({ indexedPhotos: 0, indexedFaces: 0 });
    return;
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.FACE_WORKER_API_KEY) {
    headers["X-Worker-Api-Key"] = process.env.FACE_WORKER_API_KEY;
  }
  if (process.env.FACE_SERVICE_SECRET) {
    headers["x-face-secret"] = process.env.FACE_SERVICE_SECRET;
  }

  const endpoint = `${faceServiceUrl.replace(/\/$/, "")}/embed-url`;
  let indexedFaces = 0;
  let indexedPhotos = 0;
  const CONCURRENCY = 5;
  let cursor = 0;

  async function worker() {
    while (cursor < eventPhotos.length) {
      const photo = eventPhotos[cursor++];
      try {
        const url = await createPresignedGetUrl(photo.previewKey, 300);
        const resp = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({ url }),
          signal: AbortSignal.timeout(30000),
        });
        if (!resp.ok) continue;
        const data = (await resp.json()) as { descriptors: number[][] };
        await db
          .delete(photoFaces)
          .where(and(eq(photoFaces.eventId, eventId), eq(photoFaces.photoId, photo.id)));
        if (data.descriptors?.length > 0) {
          await db.insert(photoFaces).values(
            data.descriptors.map((descriptor) => ({
              eventId,
              photoId: photo.id,
              descriptor,
            }))
          );
          indexedFaces += data.descriptors.length;
        }
        indexedPhotos++;
      } catch {
        // Skip failed photo and continue batch
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, eventPhotos.length) }, () => worker())
  );

  res.json({ indexedPhotos, indexedFaces });
});

const bulkDeleteSchema = z.object({
  photoIds: z.array(z.string().uuid()).min(1).max(500),
});

router.post("/:id/photos/bulk-delete", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const parsed = bulkDeleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid photoIds" });
    return;
  }

  const targetPhotos = await db
    .select({
      id: photos.id,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      fileSizeBytes: photos.fileSizeBytes,
    })
    .from(photos)
    .where(
      and(
        eq(photos.eventId, eventId),
        eq(photos.studioId, studioId),
        inArray(photos.id, parsed.data.photoIds)
      )
    );

  if (targetPhotos.length === 0) {
    res.json({ deleted: 0 });
    return;
  }

  await deleteR2Objects(
    targetPhotos.flatMap((p) => [p.thumbKey, p.previewKey])
  );

  await db
    .delete(photos)
    .where(
      and(
        eq(photos.eventId, eventId),
        eq(photos.studioId, studioId),
        inArray(
          photos.id,
          targetPhotos.map((p) => p.id)
        )
      )
    );

  const freedBytes = targetPhotos.reduce(
    (sum, p) => sum + (p.fileSizeBytes || 0),
    0
  );
  if (freedBytes > 0) {
    await db
      .update(studios)
      .set({
        storageUsedBytes: sql`GREATEST(0, ${studios.storageUsedBytes} - ${freedBytes})`,
      })
      .where(eq(studios.id, studioId));
  }

  res.json({ deleted: targetPhotos.length });
});

export default router;

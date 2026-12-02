import crypto from "crypto";
import { Router } from "express";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { events, photoFaces, photos } from "../db/schema";
import { requireAdmin } from "../middleware/requireAdmin";
import {
  createPresignedGetUrl,
  createPresignedPutUrl,
  deleteR2Object,
  isR2Configured,
} from "../lib/r2";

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

router.post("/:id/uploads/presign", async (req, res) => {
  const eventId = String(req.params.id);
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
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const folderId = parsed.data.folderId ?? null;
  const filenames = Array.from(new Set(parsed.data.files.map((f) => f.filename)));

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
    parsed.data.files.map(async (file) => {
      const identityKey = `${file.filename}::${file.fileSizeBytes}::${file.lastModifiedMs}`;
      if (existingSet.has(identityKey)) {
        return {
          clientId: file.clientId,
          duplicate: true,
        };
      }

      const photoId = crypto.randomUUID();
      const ext = file.contentType === "image/jpeg" ? "jpg" : "webp";
      const thumbKey = `events/${eventId}/thumbs/${photoId}.${ext}`;
      const previewKey = `events/${eventId}/previews/${photoId}.${ext}`;

      const [thumbUploadUrl, previewUploadUrl] = await Promise.all([
        createPresignedPutUrl(thumbKey, file.contentType, 600),
        createPresignedPutUrl(previewKey, file.contentType, 600),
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

router.post("/:id/uploads/confirm", async (req, res) => {
  const eventId = String(req.params.id);
  const parsed = confirmBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid confirm payload" });
    return;
  }

  const [event] = await db
    .select({ id: events.id, status: events.status })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const rowsToInsert = parsed.data.photos.map((p) => ({
    id: p.id,
    eventId,
    folderId: p.folderId ?? null,
    originalFilename: p.originalFilename,
    thumbKey: p.thumbKey,
    previewKey: p.previewKey,
    width: p.width,
    height: p.height,
    blurhash: p.blurhash,
    fileSizeBytes: p.fileSizeBytes,
    lastModifiedMs: p.lastModifiedMs,
    status: "ready" as const,
  }));

  await db.insert(photos).values(rowsToInsert).onConflictDoNothing();

  if (event.status === "draft") {
    await db
      .update(events)
      .set({ status: "ready", updatedAt: new Date() })
      .where(eq(events.id, eventId));
  }

  res.status(201).json({ confirmed: rowsToInsert.length });
});

router.get("/:id/photos", async (req, res) => {
  const eventId = String(req.params.id);
  const folderId = req.query.folderId ? String(req.query.folderId) : null;
  const limit = Math.min(Number(req.query.limit || 100), 200);
  const offset = Math.max(Number(req.query.offset || 0), 0);

  const whereClause = folderId
    ? and(eq(photos.eventId, eventId), eq(photos.folderId, folderId))
    : eq(photos.eventId, eventId);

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

router.delete("/:id/photos/:photoId", async (req, res) => {
  const eventId = String(req.params.id);
  const photoId = String(req.params.photoId);

  const [deleted] = await db
    .delete(photos)
    .where(and(eq(photos.id, photoId), eq(photos.eventId, eventId)))
    .returning({
      id: photos.id,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
    });

  if (!deleted) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }

  await Promise.allSettled([
    deleteR2Object(deleted.thumbKey),
    deleteR2Object(deleted.previewKey),
  ]);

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

  const rows: Array<{ eventId: string; photoId: string; descriptor: number[] }> = [];
  for (const entry of parsed.data.entries) {
    await db
      .delete(photoFaces)
      .where(and(eq(photoFaces.eventId, eventId), eq(photoFaces.photoId, entry.photoId)));
    for (const descVec of entry.descriptors) {
      rows.push({ eventId, photoId: entry.photoId, descriptor: descVec });
    }
  }

  if (rows.length > 0) {
    await db.insert(photoFaces).values(rows);
  }

  res.json({ indexedFaces: rows.length });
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

export default router;

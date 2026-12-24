import crypto from "crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { asc, desc, eq, and, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { comments, events, folders, photos, selections, studios } from "../db/schema";
import { hashPassword } from "../lib/auth";
import {
  generateCsv,
  generateJsonManifest,
  generateLightroomFilter,
  generateMacCommand,
  generateTxt,
  generateWindowsBat,
  type ExportSelectionRow,
} from "../lib/exporters";
import { sanitizeLog } from "../lib/sanitize";
import { createPresignedPutUrl, deleteR2Objects, isR2Configured } from "../lib/r2";
import { requireAdmin, type AuthenticatedRequest } from "../middleware/requireAdmin";

const router = Router();
router.use(requireAdmin);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
}

async function generateReadableSlug(name: string): Promise<string> {
  const base = slugify(name) || crypto.randomBytes(6).toString("hex").slice(0, 8);
  const [existing] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.slug, base))
    .limit(1);
  if (!existing) return base;
  const suffix = crypto.randomBytes(2).toString("hex");
  return `${base}-${suffix}`;
}

const createEventSchema = z.object({
  name: z.string().min(1, "Event name is required").max(160),
  clientName: z.string().min(1, "Client name is required").max(160),
  eventDate: z.string().max(40).optional().nullable(),
  selectionLimit: z.number().int().min(1).max(10000).default(450),
  password: z.string().min(6, "Gallery PIN must be at least 6 characters"),
  expiresAt: z.string().datetime().optional().nullable(),
  folders: z.array(z.string().trim().min(1).max(80)).optional(),
});

const updateEventSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  clientName: z.string().min(1).max(160).optional(),
  eventDate: z.string().max(40).optional().nullable(),
  selectionLimit: z.number().int().min(1).max(10000).optional(),
  status: z.enum(["draft", "ready", "submitted", "locked"]).optional(),
  password: z.string().min(6, "Gallery PIN must be at least 6 characters").optional(),
  expiresAt: z.string().datetime().optional().nullable(),
});

const createFolderSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required").max(80),
  sortOrder: z.number().int().min(0).optional(),
});

router.get("/", async (req: AuthenticatedRequest, res) => {
  const studioId = req.studioId!;
  const allEvents = await db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      galleryPasscode: events.galleryPasscode,
      watermarkEnabled: events.watermarkEnabled,
      status: events.status,
      expiresAt: events.expiresAt,
      coverPhotoId: events.coverPhotoId,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
    })
    .from(events)
    .where(eq(events.studioId, studioId))
    .orderBy(desc(events.createdAt));

  const photoCounts = await db
    .select({
      eventId: photos.eventId,
      count: sql<number>`count(*)::int`,
    })
    .from(photos)
    .where(eq(photos.studioId, studioId))
    .groupBy(photos.eventId);

  const selectionCounts = await db
    .select({
      eventId: selections.eventId,
      count: sql<number>`count(*)::int`,
    })
    .from(selections)
    .groupBy(selections.eventId);

  const allFolders = await db
    .select()
    .from(folders)
    .where(eq(folders.studioId, studioId))
    .orderBy(asc(folders.sortOrder), asc(folders.createdAt));

  const coverPhotos = await db
    .selectDistinctOn([photos.eventId], {
      eventId: photos.eventId,
      previewKey: photos.previewKey,
    })
    .from(photos)
    .where(eq(photos.studioId, studioId))
    .orderBy(photos.eventId, asc(photos.createdAt));

  const chosenCoverIds = allEvents
    .map((e) => e.coverPhotoId)
    .filter((id): id is string => Boolean(id));
  const chosenCoverMap = new Map<string, string>();
  if (chosenCoverIds.length > 0) {
    const chosenRows = await db
      .select({ id: photos.id, previewKey: photos.previewKey })
      .from(photos)
      .where(eq(photos.studioId, studioId));
    for (const r of chosenRows) {
      if (chosenCoverIds.includes(r.id)) {
        chosenCoverMap.set(r.id, r.previewKey);
      }
    }
  }

  const coverMap = new Map(coverPhotos.map((r) => [r.eventId, r.previewKey]));
  const photoMap = new Map(photoCounts.map((r) => [r.eventId, r.count]));
  const selectionMap = new Map(selectionCounts.map((r) => [r.eventId, r.count]));
  const folderMap = new Map<string, typeof allFolders>();

  for (const f of allFolders) {
    const list = folderMap.get(f.eventId) || [];
    list.push(f);
    folderMap.set(f.eventId, list);
  }

  res.json({
    events: allEvents.map((ev) => ({
      ...ev,
      coverPhotoKey:
        (ev.coverPhotoId ? chosenCoverMap.get(ev.coverPhotoId) : null) ??
        coverMap.get(ev.id) ??
        null,
      photoCount: photoMap.get(ev.id) ?? 0,
      selectionCount: selectionMap.get(ev.id) ?? 0,
      folders: folderMap.get(ev.id) ?? [],
    })),
  });
});

router.post("/", async (req: AuthenticatedRequest, res) => {
  const parsed = createEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const data = parsed.data;

  // Enforce studio eventLimit quota
  const [studio] = await db
    .select({ eventLimit: studios.eventLimit })
    .from(studios)
    .where(eq(studios.id, req.studioId!))
    .limit(1);

  if (studio) {
    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(events)
      .where(eq(events.studioId, req.studioId!));
    if ((countRow?.count ?? 0) >= studio.eventLimit) {
      res.status(402).json({
        error: `Event limit (${studio.eventLimit}) reached for your current plan. Please upgrade to create more events.`,
      });
      return;
    }
  }

  const passwordHash = await hashPassword(data.password);
  const slug = await generateReadableSlug(data.name.trim() || data.clientName.trim());

  const [created] = await db
    .insert(events)
    .values({
      studioId: req.studioId!,
      slug,
      name: data.name.trim(),
      clientName: data.clientName.trim(),
      eventDate: data.eventDate?.trim() || null,
      selectionLimit: data.selectionLimit,
      passwordHash,
      galleryPasscode: data.password,
      status: "draft",
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      createdBy: req.user?.id ?? null,
    })
    .returning({
      id: events.id,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      galleryPasscode: events.galleryPasscode,
      watermarkEnabled: events.watermarkEnabled,
      status: events.status,
      expiresAt: events.expiresAt,
      coverPhotoId: events.coverPhotoId,
      createdAt: events.createdAt,
    });

  const uniqueFolderNames = Array.from(
    new Set((data.folders ?? []).map((f) => f.trim()).filter(Boolean))
  );

  let createdFolders: (typeof folders.$inferSelect)[] = [];
  if (uniqueFolderNames.length > 0) {
    createdFolders = await db
      .insert(folders)
      .values(
        uniqueFolderNames.map((name, idx) => ({
          eventId: created.id,
          name,
          sortOrder: idx,
        }))
      )
      .returning();
  }

  res.status(201).json({
    event: {
      ...created,
      photoCount: 0,
      selectionCount: 0,
      folders: createdFolders,
    },
  });
});

router.get("/studio", async (req: AuthenticatedRequest, res) => {
  const [studio] = await db
    .select()
    .from(studios)
    .where(eq(studios.id, req.studioId!))
    .limit(1);

  if (!studio) {
    res.status(404).json({ error: "Studio not found" });
    return;
  }

  res.json({ studio });
});

router.patch("/studio", async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(120).optional(),
      brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      logoUrl: z.string().max(500).nullable().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid studio settings" });
    return;
  }

  const [updated] = await db
    .update(studios)
    .set(parsed.data)
    .where(eq(studios.id, req.studioId!))
    .returning();

  res.json({ studio: updated });
});

router.post("/studio/logo-presign", async (req: AuthenticatedRequest, res) => {
  if (!isR2Configured()) {
    res.status(503).json({ error: "Cloudflare R2 is not configured" });
    return;
  }
  const key = `studios/${req.studioId!}/brand/logo.webp`;
  const uploadUrl = await createPresignedPutUrl(key, "image/webp", 300);
  res.json({ uploadUrl, key });
});

router.get("/:id", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const [event] = await db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      galleryPasscode: events.galleryPasscode,
      watermarkEnabled: events.watermarkEnabled,
      status: events.status,
      expiresAt: events.expiresAt,
      coverPhotoId: events.coverPhotoId,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
    })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, studioId)))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const eventFolders = await db
    .select()
    .from(folders)
    .where(and(eq(folders.eventId, eventId), eq(folders.studioId, studioId)))
    .orderBy(asc(folders.sortOrder), asc(folders.createdAt));

  const [photoStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(photos)
    .where(and(eq(photos.eventId, eventId), eq(photos.studioId, studioId)));

  const [selectionStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(eq(selections.eventId, eventId));

  res.json({
    event: {
      ...event,
      photoCount: photoStats?.count ?? 0,
      selectionCount: selectionStats?.count ?? 0,
      folders: eventFolders,
    },
  });
});

router.patch("/:id", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const parsed = updateEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const data = parsed.data;
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (data.name !== undefined) updates.name = data.name.trim();
  if (data.clientName !== undefined) updates.clientName = data.clientName.trim();
  if (data.eventDate !== undefined) updates.eventDate = data.eventDate?.trim() || null;
  if (data.selectionLimit !== undefined) updates.selectionLimit = data.selectionLimit;
  if (data.status !== undefined) updates.status = data.status;
  if (data.expiresAt !== undefined) {
    updates.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  }
  if (data.password !== undefined) {
    updates.passwordHash = await hashPassword(data.password);
    updates.galleryPasscode = data.password;
    updates.pinVersion = sql`${events.pinVersion} + 1`;
  }

  const [updated] = await db
    .update(events)
    .set(updates)
    .where(and(eq(events.id, eventId), eq(events.studioId, req.studioId!)))
    .returning({
      id: events.id,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      galleryPasscode: events.galleryPasscode,
      watermarkEnabled: events.watermarkEnabled,
      status: events.status,
      expiresAt: events.expiresAt,
      coverPhotoId: events.coverPhotoId,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
    });

  if (!updated) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  res.json({ event: updated });
});

router.delete("/:id", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);

  // Retrieve photo keys & sizes so we can clean up stored assets and decrement quota
  const eventPhotos = await db
    .select({
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      fileSizeBytes: photos.fileSizeBytes,
    })
    .from(photos)
    .where(and(eq(photos.eventId, eventId), eq(photos.studioId, req.studioId!)));

  const freedBytes = eventPhotos.reduce((acc, p) => acc + (p.fileSizeBytes || 0), 0);

  const [deleted] = await db
    .delete(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, req.studioId!)))
    .returning({ id: events.id, name: events.name });

  if (!deleted) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  if (freedBytes > 0) {
    await db
      .update(studios)
      .set({
        storageUsedBytes: sql`GREATEST(0, ${studios.storageUsedBytes} - ${freedBytes})`,
      })
      .where(eq(studios.id, req.studioId!));
  }

  // Remove local-media directory if present
  try {
    const localDir = path.resolve(process.cwd(), "local-media", "events", eventId);
    if (fs.existsSync(localDir)) {
      fs.rmSync(localDir, { recursive: true, force: true });
    }
  } catch (err) {
    console.error("Failed to delete local-media folder:", err);
  }

  // Clean up R2 objects if configured
  if (eventPhotos.length > 0 && isR2Configured()) {
    const keys = eventPhotos.flatMap((p) => [p.thumbKey, p.previewKey]);
    deleteR2Objects(keys).catch((err) =>
      console.error("Failed to delete R2 objects:", err)
    );
  }

  res.json({ ok: true, deleted });
});

router.post("/:id/folders", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const parsed = createFolderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, req.studioId!)))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const [folder] = await db
    .insert(folders)
    .values({
      studioId: req.studioId!,
      eventId,
      name: parsed.data.name,
      sortOrder: parsed.data.sortOrder ?? 0,
    })
    .returning();

  res.status(201).json({ folder });
});

router.delete("/:id/folders/:folderId", async (req, res) => {
  const eventId = String(req.params.id);
  const folderId = String(req.params.folderId);

  const deleted = await db
    .delete(folders)
    .where(and(eq(folders.id, folderId), eq(folders.eventId, eventId)))
    .returning({ id: folders.id });

  if (deleted.length === 0) {
    res.status(404).json({ error: "Folder not found" });
    return;
  }

  res.json({ ok: true });
});

async function getEventExportRows(eventId: string) {
  const selectedRows = await db
    .select({
      photoId: photos.id,
      originalFilename: photos.originalFilename,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      width: photos.width,
      height: photos.height,
      blurhash: photos.blurhash,
      folderName: folders.name,
      selectedAt: selections.createdAt,
    })
    .from(selections)
    .innerJoin(photos, eq(selections.photoId, photos.id))
    .leftJoin(folders, eq(photos.folderId, folders.id))
    .where(eq(selections.eventId, eventId))
    .orderBy(asc(folders.sortOrder), asc(photos.originalFilename));

  const eventComments = await db
    .select()
    .from(comments)
    .where(eq(comments.eventId, eventId))
    .orderBy(asc(comments.createdAt));

  const commentMap = new Map<string, string[]>();
  for (const c of eventComments) {
    const list = commentMap.get(c.photoId) || [];
    list.push(`${c.authorName}: ${c.text}`);
    commentMap.set(c.photoId, list);
  }

  return selectedRows.map((r) => ({
    ...r,
    folderName: r.folderName || "General",
    comments: commentMap.get(r.photoId) || [],
  }));
}

router.get("/:id/selections", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const [event] = await db
    .select({ id: events.id, name: events.name, status: events.status, selectionLimit: events.selectionLimit })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.studioId, studioId)))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const items = await getEventExportRows(eventId);
  res.json({ event, selections: items });
});

router.post("/:id/selections", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const studioId = req.studioId!;
  const parsed = z
    .object({ photoIds: z.array(z.string().uuid()).min(1).max(500) })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Valid photoIds array is required" });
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

  await db
    .insert(selections)
    .values(
      parsed.data.photoIds.map((photoId) => ({
        studioId,
        eventId,
        photoId,
        deviceId: "admin",
      }))
    )
    .onConflictDoNothing();

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(and(eq(selections.eventId, eventId), eq(selections.studioId, studioId)));

  res.status(201).json({ ok: true, totalSelected: countRow?.count ?? 0 });
});

router.delete("/:id/selections/:photoId", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const photoId = String(req.params.photoId);
  const studioId = req.studioId!;

  await db
    .delete(selections)
    .where(
      and(
        eq(selections.eventId, eventId),
        eq(selections.photoId, photoId),
        eq(selections.studioId, studioId)
      )
    );

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(and(eq(selections.eventId, eventId), eq(selections.studioId, studioId)));

  res.json({ ok: true, totalSelected: countRow?.count ?? 0 });
});

router.patch("/:id/unlock", async (req, res) => {
  const eventId = String(req.params.id);
  const [updated] = await db
    .update(events)
    .set({ status: "ready", updatedAt: new Date() })
    .where(eq(events.id, eventId))
    .returning({ id: events.id, status: events.status });

  if (!updated) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  res.json({ event: updated });
});

router.get("/:id/export", async (req, res) => {
  const eventId = String(req.params.id);
  const format = String(req.query.format || "txt");

  const [event] = await db
    .select({ id: events.id, slug: events.slug, name: events.name })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const rows: ExportSelectionRow[] = await getEventExportRows(eventId);
  const safeName = sanitizeLog(event.slug).replace(/[^A-Za-z0-9_-]/g, "") || "event";

  if (format === "csv") {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}-selected.csv"`);
    res.send(generateCsv(rows));
    return;
  }

  if (format === "json") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}-selected.json"`);
    res.send(generateJsonManifest(rows));
    return;
  }

  if (format === "lightroom") {
    res.json({ filterString: generateLightroomFilter(rows), count: rows.length });
    return;
  }

  if (format === "bat") {
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="copy-selected-windows.bat"`);
    res.send(generateWindowsBat());
    return;
  }

  if (format === "command") {
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="copy-selected-mac.command"`);
    res.send(generateMacCommand());
    return;
  }

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="selected.txt"`);
  res.send(generateTxt(rows));
});

router.patch("/:id/cover", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  const photoId = String(req.body?.photoId || "").trim();
  if (!/^[0-9a-fA-F-]+$/.test(eventId) || !/^[0-9a-fA-F-]+$/.test(photoId)) {
    res.status(400).json({ error: "Invalid event or photo ID" });
    return;
  }

  const [photo] = await db
    .select({ id: photos.id, previewKey: photos.previewKey })
    .from(photos)
    .where(
      and(
        eq(photos.id, photoId),
        eq(photos.eventId, eventId),
        eq(photos.studioId, req.studioId!)
      )
    )
    .limit(1);

  if (!photo) {
    res.status(404).json({ error: "Photo not found in this event" });
    return;
  }

  await db
    .update(events)
    .set({ coverPhotoId: photo.id, updatedAt: new Date() })
    .where(and(eq(events.id, eventId), eq(events.studioId, req.studioId!)));

  res.json({ ok: true, coverPhotoId: photo.id, coverPhotoKey: photo.previewKey });
});

export default router;

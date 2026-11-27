import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { and, asc, desc, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  comments,
  events,
  folders,
  photos,
  selections,
  submissions,
} from "../db/schema";
import {
  GALLERY_COOKIE_NAME,
  getAuthCookieOptions,
  signGalleryToken,
  verifyPassword,
} from "../lib/auth";
import {
  requireGallerySession,
  type GalleryRequest,
} from "../middleware/requireGallerySession";

const router = Router();

const verifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip || "unknown")}:${req.params.slug || ""}`,
  message: { error: "Too many password attempts. Please wait 15 minutes." },
});

function isExpired(expiresAt: Date | null): boolean {
  return Boolean(expiresAt && expiresAt.getTime() < Date.now());
}

router.get("/:slug/public-info", async (req, res) => {
  const slug = String(req.params.slug);
  const [event] = await db
    .select({
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      expiresAt: events.expiresAt,
      status: events.status,
    })
    .from(events)
    .where(eq(events.slug, slug))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Gallery not found" });
    return;
  }

  if (isExpired(event.expiresAt)) {
    res.status(410).json({ error: "This gallery has expired" });
    return;
  }

  res.json({
    name: event.name,
    clientName: event.clientName,
    eventDate: event.eventDate,
    status: event.status,
  });
});

router.post("/:slug/verify", verifyRateLimiter, async (req, res) => {
  const slug = String(req.params.slug);
  const parsed = z
    .object({ password: z.string().min(1, "Password is required") })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Password is required" });
    return;
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.slug, slug))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Gallery not found" });
    return;
  }

  if (isExpired(event.expiresAt)) {
    res.status(410).json({ error: "This gallery has expired" });
    return;
  }

  const valid = await verifyPassword(parsed.data.password, event.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Incorrect gallery password" });
    return;
  }

  const token = await signGalleryToken({ eventId: event.id, slug: event.slug });
  res.cookie(
    GALLERY_COOKIE_NAME,
    token,
    getAuthCookieOptions(30 * 24 * 60 * 60 * 1000)
  );
  res.json({ ok: true, eventId: event.id });
});

router.get("/:slug/meta", requireGallerySession, async (req: GalleryRequest, res) => {
  const eventId = req.gallery!.eventId;

  const [event] = await db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      status: events.status,
      expiresAt: events.expiresAt,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Gallery not found" });
    return;
  }

  if (isExpired(event.expiresAt)) {
    res.status(410).json({ error: "This gallery has expired" });
    return;
  }

  const eventFolders = await db
    .select()
    .from(folders)
    .where(eq(folders.eventId, eventId))
    .orderBy(asc(folders.sortOrder), asc(folders.createdAt));

  const [selStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(eq(selections.eventId, eventId));

  const [photoStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(photos)
    .where(eq(photos.eventId, eventId));

  res.json({
    event: {
      ...event,
      totalPhotos: photoStats?.count ?? 0,
      totalSelected: selStats?.count ?? 0,
      folders: eventFolders,
    },
  });
});

router.get("/:slug/photos", requireGallerySession, async (req: GalleryRequest, res) => {
  const eventId = req.gallery!.eventId;
  const folderId = req.query.folderId ? String(req.query.folderId) : null;
  const filter = String(req.query.filter || "all");
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const limit = Math.min(Number(req.query.limit || 100), 100);

  const conditions = [eq(photos.eventId, eventId), eq(photos.status, "ready")];
  if (folderId) {
    conditions.push(eq(photos.folderId, folderId));
  }
  if (cursor) {
    const cursorDate = new Date(cursor);
    if (!Number.isNaN(cursorDate.getTime())) {
      conditions.push(lt(photos.createdAt, cursorDate));
    }
  }

  if (filter === "selected") {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM selections s WHERE s.event_id = ${eventId} AND s.photo_id = ${photos.id})`
    );
  } else if (filter === "unreviewed") {
    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM selections s WHERE s.event_id = ${eventId} AND s.photo_id = ${photos.id})`
    );
  }

  const rows = await db
    .select({
      id: photos.id,
      folderId: photos.folderId,
      originalFilename: photos.originalFilename,
      thumbKey: photos.thumbKey,
      previewKey: photos.previewKey,
      width: photos.width,
      height: photos.height,
      blurhash: photos.blurhash,
      createdAt: photos.createdAt,
      isSelected: sql<boolean>`EXISTS (SELECT 1 FROM selections s WHERE s.event_id = ${eventId} AND s.photo_id = ${photos.id})`,
      commentCount: sql<number>`(SELECT count(*)::int FROM comments c WHERE c.photo_id = ${photos.id})`,
    })
    .from(photos)
    .where(and(...conditions))
    .orderBy(desc(photos.createdAt))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore
    ? items[items.length - 1].createdAt.toISOString()
    : null;

  res.json({ photos: items, nextCursor });
});

router.post("/:slug/selections", requireGallerySession, async (req: GalleryRequest, res) => {
  const eventId = req.gallery!.eventId;
  const parsed = z
    .object({
      photoId: z.string().uuid(),
      deviceId: z.string().max(120).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Valid photoId is required" });
    return;
  }

  const { photoId, deviceId } = parsed.data;

  // Atomic CTE: locks event row FOR UPDATE, checks status & count, inserts with ON CONFLICT DO NOTHING
  const result = await db.execute(sql`
    WITH locked_event AS (
      SELECT id, selection_limit, status
      FROM events
      WHERE id = ${eventId}
      FOR UPDATE
    ),
    already_selected AS (
      SELECT 1 AS exists_flag
      FROM selections
      WHERE event_id = ${eventId} AND photo_id = ${photoId}
    ),
    current_count AS (
      SELECT count(*)::int AS cnt
      FROM selections
      WHERE event_id = ${eventId}
    ),
    inserted AS (
      INSERT INTO selections (event_id, photo_id, device_id)
      SELECT ${eventId}, ${photoId}, ${deviceId ?? null}
      FROM locked_event, current_count
      WHERE locked_event.status NOT IN ('submitted', 'locked')
        AND (current_count.cnt < locked_event.selection_limit OR EXISTS (SELECT 1 FROM already_selected))
      ON CONFLICT (event_id, photo_id) DO NOTHING
      RETURNING id
    )
    SELECT
      locked_event.status AS event_status,
      locked_event.selection_limit AS selection_limit,
      current_count.cnt AS prev_count,
      EXISTS (SELECT 1 FROM inserted) AS was_inserted,
      EXISTS (SELECT 1 FROM already_selected) AS was_already_selected
    FROM locked_event, current_count
  `);

  const row = result.rows[0] as
    | {
        event_status: string;
        selection_limit: number;
        prev_count: number;
        was_inserted: boolean;
        was_already_selected: boolean;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  if (row.event_status === "submitted" || row.event_status === "locked") {
    res.status(403).json({ error: "Selection is locked" });
    return;
  }

  if (!row.was_inserted && !row.was_already_selected && row.prev_count >= row.selection_limit) {
    res.status(409).json({
      error: `Selection limit of ${row.selection_limit} reached`,
      totalSelected: row.prev_count,
      selectionLimit: row.selection_limit,
    });
    return;
  }

  const totalSelected = row.was_inserted ? row.prev_count + 1 : row.prev_count;
  res.json({ selected: true, totalSelected });
});

router.delete(
  "/:slug/selections/:photoId",
  requireGallerySession,
  async (req: GalleryRequest, res) => {
    const eventId = req.gallery!.eventId;
    const photoId = String(req.params.photoId);

    const [event] = await db
      .select({ status: events.status })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event) {
      res.status(404).json({ error: "Event not found" });
      return;
    }

    if (event.status === "submitted" || event.status === "locked") {
      res.status(403).json({ error: "Selection is locked" });
      return;
    }

    await db
      .delete(selections)
      .where(and(eq(selections.eventId, eventId), eq(selections.photoId, photoId)));

    const [selStats] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(selections)
      .where(eq(selections.eventId, eventId));

    res.json({ selected: false, totalSelected: selStats?.count ?? 0 });
  }
);

router.get(
  "/:slug/selections/sync",
  requireGallerySession,
  async (req: GalleryRequest, res) => {
    const eventId = req.gallery!.eventId;

    const [event] = await db
      .select({ status: events.status })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    const rows = await db
      .select({ photoId: selections.photoId })
      .from(selections)
      .where(eq(selections.eventId, eventId));

    const selectedPhotoIds = rows.map((r) => r.photoId);
    res.json({
      selectedPhotoIds,
      totalSelected: selectedPhotoIds.length,
      status: event?.status ?? "ready",
    });
  }
);

router.get(
  "/:slug/photos/:photoId/comments",
  requireGallerySession,
  async (req: GalleryRequest, res) => {
    const eventId = req.gallery!.eventId;
    const photoId = String(req.params.photoId);

    const rows = await db
      .select()
      .from(comments)
      .where(and(eq(comments.eventId, eventId), eq(comments.photoId, photoId)))
      .orderBy(asc(comments.createdAt));

    res.json({ comments: rows });
  }
);

router.post("/:slug/comments", requireGallerySession, async (req: GalleryRequest, res) => {
  const eventId = req.gallery!.eventId;
  const parsed = z
    .object({
      photoId: z.string().uuid(),
      authorName: z.string().trim().min(1).max(60).optional(),
      text: z.string().trim().min(1, "Comment cannot be empty").max(500),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid comment" });
    return;
  }

  const [created] = await db
    .insert(comments)
    .values({
      eventId,
      photoId: parsed.data.photoId,
      authorName: parsed.data.authorName || "Client",
      text: parsed.data.text,
    })
    .returning();

  res.status(201).json({ comment: created });
});

router.post("/:slug/submit", requireGallerySession, async (req: GalleryRequest, res) => {
  const eventId = req.gallery!.eventId;

  const [event] = await db
    .select({ id: events.id, name: events.name, clientName: events.clientName, status: events.status })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  if (event.status === "submitted" || event.status === "locked") {
    res.status(409).json({ error: "Selection has already been submitted" });
    return;
  }

  const [selStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(eq(selections.eventId, eventId));

  const totalSelected = selStats?.count ?? 0;
  if (totalSelected === 0) {
    res.status(400).json({ error: "Please select at least 1 photo before submitting" });
    return;
  }

  await db
    .update(events)
    .set({ status: "submitted", updatedAt: new Date() })
    .where(eq(events.id, eventId));

  const [submission] = await db
    .insert(submissions)
    .values({ eventId, totalSelected })
    .returning();

  // Optional webhook notification to studio
  const webhookUrl = process.env.STUDIO_NOTIFY_WEBHOOK_URL;
  if (webhookUrl) {
    fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "gallery.submitted",
        eventId: event.id,
        eventName: event.name,
        clientName: event.clientName,
        totalSelected,
        submittedAt: submission.submittedAt,
      }),
    }).catch((err) => console.error("Webhook notify failed:", err));
  }

  res.json({ ok: true, submission });
});

export default router;

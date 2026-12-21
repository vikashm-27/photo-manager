import { Router } from "express";
import { and, asc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { comments, events, folders, photos, selections, studios, users } from "../db/schema";
import { sendPreExpiryWarningEmail } from "../lib/email";
import { generateCsv } from "../lib/exporters";
import { deleteR2Objects, isR2Configured } from "../lib/r2";

const router = Router();

router.post("/daily", async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization || "";
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    res.status(401).json({ error: "Unauthorized cron request" });
    return;
  }

  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const graceCutoff = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);

  // Step 1: 7-Day Pre-Expiry Warnings
  const expiringEvents = await db
    .select()
    .from(events)
    .where(
      and(
        isNotNull(events.expiresAt),
        lte(events.expiresAt, in7Days),
        eq(events.expiryWarned, false),
        isNull(events.archivedAt)
      )
    );

  let warnedCount = 0;
  for (const ev of expiringEvents) {
    if (!ev.studioId) continue;
    const [adminUser] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.studioId, ev.studioId))
      .limit(1);

    if (adminUser?.email) {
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
        .where(eq(selections.eventId, ev.id))
        .orderBy(asc(folders.sortOrder), asc(photos.originalFilename));

      const csvContent = generateCsv(
        selectedRows.map((r) => ({
          ...r,
          folderName: r.folderName || "General",
          comments: [],
        }))
      );

      await sendPreExpiryWarningEmail({
        to: adminUser.email,
        eventName: ev.name,
        expiresAt: ev.expiresAt!.toISOString().slice(0, 10),
        csvFilename: `${ev.slug}-selections-backup.csv`,
        csvContent,
      });
    }

    await db
      .update(events)
      .set({ expiryWarned: true, updatedAt: new Date() })
      .where(eq(events.id, ev.id));
    warnedCount++;
  }

  // Step 2: Archive events expired for > 15 days
  const expiredEvents = await db
    .select()
    .from(events)
    .where(
      and(
        isNotNull(events.expiresAt),
        lte(events.expiresAt, graceCutoff),
        isNull(events.archivedAt)
      )
    );

  let archivedCount = 0;
  for (const ev of expiredEvents) {
    const eventPhotos = await db
      .select({
        thumbKey: photos.thumbKey,
        previewKey: photos.previewKey,
        fileSizeBytes: photos.fileSizeBytes,
      })
      .from(photos)
      .where(eq(photos.eventId, ev.id));

    if (eventPhotos.length > 0 && isR2Configured()) {
      await deleteR2Objects(eventPhotos.flatMap((p) => [p.thumbKey, p.previewKey]));
    }

    const freedBytes = eventPhotos.reduce((acc, p) => acc + (p.fileSizeBytes || 0), 0);

    await db
      .update(events)
      .set({ archivedAt: new Date(), status: "locked", updatedAt: new Date() })
      .where(eq(events.id, ev.id));

    if (ev.studioId && freedBytes > 0) {
      await db
        .update(studios)
        .set({
          storageUsedBytes: sql`GREATEST(0, ${studios.storageUsedBytes} - ${freedBytes})`,
        })
        .where(eq(studios.id, ev.studioId));
    }
    archivedCount++;
  }

  // Silence unused import warning for comments if not needed
  void comments;

  res.json({ ok: true, warnedCount, archivedCount });
});

export default router;

import { Router } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { auditLogs, events, photos, selections, studios } from "../db/schema";
import { requireSuperAdmin } from "../middleware/requireSuperAdmin";

const router = Router();
router.use(requireSuperAdmin);

router.get("/overview", async (_req, res) => {
  const allStudios = await db
    .select()
    .from(studios)
    .orderBy(desc(studios.createdAt));

  const recentLogs = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  res.json({
    totalStudios: allStudios.length,
    studios: allStudios,
    auditLogs: recentLogs,
  });
});

router.get("/events/:id", async (req, res) => {
  const eventId = String(req.params.id);
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const [photoStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(photos)
    .where(eq(photos.eventId, eventId));

  const [selectionStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(selections)
    .where(eq(selections.eventId, eventId));

  res.json({
    event: {
      ...event,
      passwordHash: undefined,
      photoCount: photoStats?.count ?? 0,
      selectionCount: selectionStats?.count ?? 0,
    },
  });
});

export default router;

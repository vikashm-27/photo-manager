import { Router } from "express";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  adminSessions,
  auditLogs,
  events,
  photos,
  platformSettings,
  selections,
  studios,
  users,
} from "../db/schema";
import { requireSuperAdmin } from "../middleware/requireSuperAdmin";
import type { AuthenticatedRequest } from "../middleware/requireAdmin";

const router = Router();
router.use(requireSuperAdmin);

const updateStudioSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    plan: z.enum(["trial", "starter", "pro"]).optional(),
    eventLimit: z.number().int().min(0).max(10000).optional(),
    storageLimitGb: z.number().min(0.1).max(10000).optional(),
    customDomain: z.string().trim().max(255).nullable().optional(),
    brandColor: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Brand color must be a 6-digit hex code")
      .optional(),
  })
  .strict();

const updateEventSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    status: z.enum(["draft", "ready", "submitted", "locked"]).optional(),
    selectionLimit: z.number().int().min(0).max(10000).optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .strict();

router.get("/overview", async (_req, res) => {
  const [
    studioStats,
    userStats,
    eventStats,
    photoStats,
    selectionStats,
    sessionStats,
    statusRows,
    recentLogs,
  ] = await Promise.all([
    db
      .select({
        count: sql<number>`count(*)::int`,
        storageUsedBytes: sql<number>`coalesce(sum(${studios.storageUsedBytes}), 0)::bigint`,
        storageLimitBytes: sql<number>`coalesce(sum(${studios.storageLimitBytes}), 0)::bigint`,
      })
      .from(studios),
    db.select({ count: sql<number>`count(*)::int` }).from(users),
    db.select({ count: sql<number>`count(*)::int` }).from(events),
    db.select({ count: sql<number>`count(*)::int` }).from(photos),
    db.select({ count: sql<number>`count(*)::int` }).from(selections),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminSessions)
      .where(
        and(
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, new Date())
        )
      ),
    db
      .select({
        status: events.status,
        count: sql<number>`count(*)::int`,
      })
      .from(events)
      .groupBy(events.status),
    db
      .select({
        id: auditLogs.id,
        studioId: auditLogs.studioId,
        studioName: studios.name,
        eventId: auditLogs.eventId,
        actorType: auditLogs.actorType,
        actorId: auditLogs.actorId,
        action: auditLogs.action,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(studios, eq(auditLogs.studioId, studios.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50),
  ]);

  const eventsByStatus: Record<string, number> = {
    draft: 0,
    ready: 0,
    submitted: 0,
    locked: 0,
  };
  for (const row of statusRows) {
    eventsByStatus[row.status] = row.count;
  }

  res.json({
    kpis: {
      totalStudios: studioStats[0]?.count ?? 0,
      totalUsers: userStats[0]?.count ?? 0,
      totalEvents: eventStats[0]?.count ?? 0,
      totalPhotos: photoStats[0]?.count ?? 0,
      totalSelections: selectionStats[0]?.count ?? 0,
      totalStorageUsedBytes: Number(studioStats[0]?.storageUsedBytes ?? 0),
      totalStorageLimitBytes: Number(studioStats[0]?.storageLimitBytes ?? 0),
      activeSessionsCount: sessionStats[0]?.count ?? 0,
      eventsByStatus,
    },
    auditLogs: recentLogs,
  });
});

router.get("/studios", async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();

  const [allStudios, userCounts, eventCounts, photoCounts, selectionCounts, owners] =
    await Promise.all([
      db.select().from(studios).orderBy(desc(studios.createdAt)),
      db
        .select({
          studioId: users.studioId,
          count: sql<number>`count(*)::int`,
        })
        .from(users)
        .groupBy(users.studioId),
      db
        .select({
          studioId: events.studioId,
          count: sql<number>`count(*)::int`,
        })
        .from(events)
        .groupBy(events.studioId),
      db
        .select({
          studioId: photos.studioId,
          count: sql<number>`count(*)::int`,
        })
        .from(photos)
        .groupBy(photos.studioId),
      db
        .select({
          studioId: selections.studioId,
          count: sql<number>`count(*)::int`,
        })
        .from(selections)
        .groupBy(selections.studioId),
      db
        .select({
          studioId: users.studioId,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(users.createdAt),
    ]);

  const userCountMap = new Map(userCounts.map((r) => [r.studioId, r.count]));
  const eventCountMap = new Map(eventCounts.map((r) => [r.studioId, r.count]));
  const photoCountMap = new Map(photoCounts.map((r) => [r.studioId, r.count]));
  const selectionCountMap = new Map(selectionCounts.map((r) => [r.studioId, r.count]));

  const ownerMap = new Map<string, { name: string; email: string }>();
  for (const u of owners) {
    if (!u.studioId) continue;
    if (!ownerMap.has(u.studioId) || u.role === "admin" || u.role === "super_admin") {
      ownerMap.set(u.studioId, { name: u.name, email: u.email });
    }
  }

  let rows = allStudios.map((s) => {
    const owner = ownerMap.get(s.id);
    return {
      ...s,
      userCount: userCountMap.get(s.id) ?? 0,
      eventCount: eventCountMap.get(s.id) ?? 0,
      photoCount: photoCountMap.get(s.id) ?? 0,
      selectionCount: selectionCountMap.get(s.id) ?? 0,
      ownerName: owner?.name ?? null,
      ownerEmail: owner?.email ?? null,
    };
  });

  if (search) {
    rows = rows.filter(
      (s) =>
        s.name.toLowerCase().includes(search) ||
        s.slug.toLowerCase().includes(search) ||
        (s.ownerEmail || "").toLowerCase().includes(search) ||
        (s.customDomain || "").toLowerCase().includes(search)
    );
  }

  res.json({ studios: rows });
});

router.patch("/studios/:id", async (req: AuthenticatedRequest, res) => {
  const studioId = String(req.params.id);
  if (!/^[0-9a-fA-F-]+$/.test(studioId)) {
    res.status(400).json({ error: "Invalid studio ID" });
    return;
  }

  const parsed = updateStudioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const [existing] = await db
    .select()
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Studio not found" });
    return;
  }

  const updates: Partial<typeof studios.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.plan !== undefined) updates.plan = parsed.data.plan;
  if (parsed.data.eventLimit !== undefined) updates.eventLimit = parsed.data.eventLimit;
  if (parsed.data.storageLimitGb !== undefined) {
    updates.storageLimitBytes = Math.round(parsed.data.storageLimitGb * 1024 * 1024 * 1024);
  }
  if (parsed.data.customDomain !== undefined) {
    updates.customDomain = parsed.data.customDomain || null;
  }
  if (parsed.data.brandColor !== undefined) updates.brandColor = parsed.data.brandColor;

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "No changes provided" });
    return;
  }

  const [updated] = await db
    .update(studios)
    .set(updates)
    .where(eq(studios.id, studioId))
    .returning();

  await db.insert(auditLogs).values({
    studioId,
    actorType: "super_admin",
    actorId: req.user!.id,
    action: "studio_updated",
    metadata: {
      changes: parsed.data,
      byEmail: req.user!.email,
    },
  });

  res.json({ studio: updated });
});

router.post("/studios/:id/revoke-sessions", async (req: AuthenticatedRequest, res) => {
  const studioId = String(req.params.id);
  if (!/^[0-9a-fA-F-]+$/.test(studioId)) {
    res.status(400).json({ error: "Invalid studio ID" });
    return;
  }

  const [existing] = await db
    .select({ id: studios.id, name: studios.name })
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Studio not found" });
    return;
  }

  const studioUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.studioId, studioId));

  await db.transaction(async (tx) => {
    await tx
      .update(studios)
      .set({ tokenVersion: sql`${studios.tokenVersion} + 1` })
      .where(eq(studios.id, studioId));

    for (const u of studioUsers) {
      await tx
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(adminSessions.userId, u.id), isNull(adminSessions.revokedAt)));
    }

    await tx.insert(auditLogs).values({
      studioId,
      actorType: "super_admin",
      actorId: req.user!.id,
      action: "studio_sessions_revoked",
      metadata: {
        studioName: existing.name,
        byEmail: req.user!.email,
      },
    });
  });

  res.json({ ok: true });
});

router.delete("/studios/:id", async (req: AuthenticatedRequest, res) => {
  const studioId = String(req.params.id);
  if (!/^[0-9a-fA-F-]+$/.test(studioId)) {
    res.status(400).json({ error: "Invalid studio ID" });
    return;
  }

  if (req.user?.studioId === studioId) {
    res.status(400).json({ error: "Cannot delete the studio attached to your own super admin account" });
    return;
  }

  const [deleted] = await db
    .delete(studios)
    .where(eq(studios.id, studioId))
    .returning({ id: studios.id, name: studios.name, slug: studios.slug });

  if (!deleted) {
    res.status(404).json({ error: "Studio not found" });
    return;
  }

  await db.insert(auditLogs).values({
    actorType: "super_admin",
    actorId: req.user!.id,
    action: "studio_deleted",
    metadata: {
      deletedStudioId: deleted.id,
      deletedStudioName: deleted.name,
      deletedStudioSlug: deleted.slug,
      byEmail: req.user!.email,
    },
  });

  res.json({ ok: true, deleted });
});

router.get("/users", async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();

  const rows = await db
    .select({
      id: users.id,
      studioId: users.studioId,
      studioName: studios.name,
      studioSlug: studios.slug,
      name: users.name,
      email: users.email,
      role: users.role,
      totpEnabled: users.totpEnabled,
      failedLoginAttempts: users.failedLoginAttempts,
      lockedUntil: users.lockedUntil,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(studios, eq(users.studioId, studios.id))
    .orderBy(desc(users.createdAt));

  const filtered = search
    ? rows.filter(
        (u) =>
          u.name.toLowerCase().includes(search) ||
          u.email.toLowerCase().includes(search) ||
          (u.studioName || "").toLowerCase().includes(search)
      )
    : rows;

  res.json({ users: filtered });
});

router.patch("/users/:id/unlock", async (req: AuthenticatedRequest, res) => {
  const userId = String(req.params.id);
  if (!/^[0-9a-fA-F-]+$/.test(userId)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  const [updated] = await db
    .update(users)
    .set({ failedLoginAttempts: 0, lockedUntil: null })
    .where(eq(users.id, userId))
    .returning({ id: users.id, email: users.email, studioId: users.studioId });

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  await db.insert(auditLogs).values({
    studioId: updated.studioId,
    actorType: "super_admin",
    actorId: req.user!.id,
    action: "user_unlocked",
    metadata: {
      unlockedUserEmail: updated.email,
      byEmail: req.user!.email,
    },
  });

  res.json({ ok: true, user: updated });
});

router.get("/events", async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const statusFilter = String(req.query.status || "").trim().toLowerCase();

  const [allEvents, photoCounts, selectionCounts] = await Promise.all([
    db
      .select({
        id: events.id,
        studioId: events.studioId,
        studioName: studios.name,
        studioSlug: studios.slug,
        slug: events.slug,
        name: events.name,
        clientName: events.clientName,
        eventDate: events.eventDate,
        selectionLimit: events.selectionLimit,
        watermarkEnabled: events.watermarkEnabled,
        status: events.status,
        expiresAt: events.expiresAt,
        createdAt: events.createdAt,
        updatedAt: events.updatedAt,
      })
      .from(events)
      .leftJoin(studios, eq(events.studioId, studios.id))
      .orderBy(desc(events.createdAt)),
    db
      .select({
        eventId: photos.eventId,
        count: sql<number>`count(*)::int`,
      })
      .from(photos)
      .groupBy(photos.eventId),
    db
      .select({
        eventId: selections.eventId,
        count: sql<number>`count(*)::int`,
      })
      .from(selections)
      .groupBy(selections.eventId),
  ]);

  const photoMap = new Map(photoCounts.map((r) => [r.eventId, r.count]));
  const selectionMap = new Map(selectionCounts.map((r) => [r.eventId, r.count]));

  let rows = allEvents.map((e) => ({
    ...e,
    photoCount: photoMap.get(e.id) ?? 0,
    selectionCount: selectionMap.get(e.id) ?? 0,
  }));

  if (statusFilter && statusFilter !== "all") {
    rows = rows.filter((e) => e.status === statusFilter);
  }
  if (search) {
    rows = rows.filter(
      (e) =>
        e.name.toLowerCase().includes(search) ||
        e.clientName.toLowerCase().includes(search) ||
        e.slug.toLowerCase().includes(search) ||
        (e.studioName || "").toLowerCase().includes(search)
    );
  }

  res.json({ events: rows });
});

router.patch("/events/:id", async (req: AuthenticatedRequest, res) => {
  const eventId = String(req.params.id);
  if (!/^[0-9a-fA-F-]+$/.test(eventId)) {
    res.status(400).json({ error: "Invalid event ID" });
    return;
  }

  const parsed = updateEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const [existing] = await db
    .select({ id: events.id, studioId: events.studioId, name: events.name })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  const updates: Partial<typeof events.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.selectionLimit !== undefined) {
    updates.selectionLimit = parsed.data.selectionLimit;
  }
  if (parsed.data.expiresAt !== undefined) {
    updates.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
  }

  const [updated] = await db
    .update(events)
    .set(updates)
    .where(eq(events.id, eventId))
    .returning({
      id: events.id,
      studioId: events.studioId,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      status: events.status,
      selectionLimit: events.selectionLimit,
      expiresAt: events.expiresAt,
      updatedAt: events.updatedAt,
    });

  await db.insert(auditLogs).values({
    studioId: existing.studioId,
    eventId,
    actorType: "super_admin",
    actorId: req.user!.id,
    action: "event_updated",
    metadata: {
      changes: parsed.data,
      byEmail: req.user!.email,
    },
  });

  res.json({ event: updated });
});

router.get("/events/:id", async (req, res) => {
  const eventId = String(req.params.id);
  const [event] = await db
    .select({
      id: events.id,
      studioId: events.studioId,
      slug: events.slug,
      name: events.name,
      clientName: events.clientName,
      eventDate: events.eventDate,
      selectionLimit: events.selectionLimit,
      watermarkEnabled: events.watermarkEnabled,
      status: events.status,
      expiresAt: events.expiresAt,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
    })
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
      photoCount: photoStats?.count ?? 0,
      selectionCount: selectionStats?.count ?? 0,
    },
  });
});

router.get("/audit-logs", async (req, res) => {
  const actionFilter = String(req.query.action || "").trim();
  const limitParam = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

  const rows = await db
    .select({
      id: auditLogs.id,
      studioId: auditLogs.studioId,
      studioName: studios.name,
      eventId: auditLogs.eventId,
      actorType: auditLogs.actorType,
      actorId: auditLogs.actorId,
      action: auditLogs.action,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(studios, eq(auditLogs.studioId, studios.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limitParam);

  const filtered =
    actionFilter && actionFilter !== "all"
      ? rows.filter((l) => l.action === actionFilter)
      : rows;

  res.json({ auditLogs: filtered });
});

const updatePlatformSettingsSchema = z
  .object({
    signupsEnabled: z.boolean().optional(),
    maintenanceMode: z.boolean().optional(),
    announcementBanner: z.string().trim().max(300).nullable().optional(),
    announcementEnabled: z.boolean().optional(),
    defaultStorageLimitGb: z.number().min(0.5).max(1000).optional(),
    defaultEventLimit: z.number().int().min(1).max(1000).optional(),
    faceSearchGloballyEnabled: z.boolean().optional(),
  })
  .strict();

async function getOrCreatePlatformSettings() {
  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(platformSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [retry] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1))
    .limit(1);
  return retry;
}

router.get("/settings", async (_req, res) => {
  const settings = await getOrCreatePlatformSettings();
  res.json({
    settings,
    envStatus: {
      superAdminEmailConfigured: Boolean((process.env.SUPER_ADMIN_EMAIL || "").trim()),
      require2fa: process.env.SUPER_ADMIN_REQUIRE_2FA !== "false",
      resendConfigured: Boolean((process.env.RESEND_API_KEY || "").trim()),
      razorpayConfigured: Boolean(
        (process.env.RAZORPAY_KEY_ID || "").trim() &&
          (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim()
      ),
    },
  });
});

router.patch("/settings", async (req: AuthenticatedRequest, res) => {
  const parsed = updatePlatformSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid settings" });
    return;
  }

  await getOrCreatePlatformSettings();

  const updates: Partial<typeof platformSettings.$inferInsert> = {
    updatedAt: new Date(),
    updatedBy: req.user!.id,
  };
  if (parsed.data.signupsEnabled !== undefined) {
    updates.signupsEnabled = parsed.data.signupsEnabled;
  }
  if (parsed.data.maintenanceMode !== undefined) {
    updates.maintenanceMode = parsed.data.maintenanceMode;
  }
  if (parsed.data.announcementBanner !== undefined) {
    updates.announcementBanner = parsed.data.announcementBanner || null;
  }
  if (parsed.data.announcementEnabled !== undefined) {
    updates.announcementEnabled = parsed.data.announcementEnabled;
  }
  if (parsed.data.defaultStorageLimitGb !== undefined) {
    updates.defaultStorageLimitBytes = Math.round(
      parsed.data.defaultStorageLimitGb * 1024 * 1024 * 1024
    );
  }
  if (parsed.data.defaultEventLimit !== undefined) {
    updates.defaultEventLimit = parsed.data.defaultEventLimit;
  }
  if (parsed.data.faceSearchGloballyEnabled !== undefined) {
    updates.faceSearchGloballyEnabled = parsed.data.faceSearchGloballyEnabled;
  }

  const [updated] = await db
    .update(platformSettings)
    .set(updates)
    .where(eq(platformSettings.id, 1))
    .returning();

  await db.insert(auditLogs).values({
    actorType: "super_admin",
    actorId: req.user!.id,
    action: "platform_settings_updated",
    metadata: {
      changes: parsed.data,
      byEmail: req.user!.email,
    },
  });

  res.json({ settings: updated });
});

export default router;

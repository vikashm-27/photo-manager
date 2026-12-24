import crypto from "crypto";
import type { NextFunction, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { auditLogs, users } from "../db/schema";
import { requireAdmin, type AuthenticatedRequest } from "./requireAdmin";

function safeEmailMatch(candidate: string, allowedList: string[]): boolean {
  const candBuf = Buffer.from(candidate.trim().toLowerCase(), "utf8");
  let matched = false;
  for (const allowed of allowedList) {
    const allowBuf = Buffer.from(allowed, "utf8");
    if (allowBuf.length === candBuf.length && crypto.timingSafeEqual(candBuf, allowBuf)) {
      matched = true;
    }
  }
  return matched;
}

async function logDenied(req: AuthenticatedRequest, reason: string) {
  try {
    const ipHash = req.ip
      ? crypto.createHash("sha256").update(req.ip).digest("hex").slice(0, 16)
      : "unknown";
    await db.insert(auditLogs).values({
      studioId: req.user?.studioId ?? null,
      actorType: req.user ? "user" : "anonymous",
      actorId: req.user?.id ?? null,
      action: "super_admin.access_denied",
      metadata: {
        reason,
        path: req.originalUrl,
        method: req.method,
        ipHash,
      },
    });
  } catch {
    // Never crash on audit log failure
  }
}

export async function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAdmin(req, res, async () => {
    const isProd = process.env.NODE_ENV === "production";
    const allowedList = (process.env.SUPER_ADMIN_EMAIL || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    // Fail-closed in production when SUPER_ADMIN_EMAIL is unset
    if (isProd && allowedList.length === 0) {
      await logDenied(req, "super_admin_email_unset_in_prod");
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (!req.user || req.user.role !== "super_admin") {
      await logDenied(req, "role_not_super_admin");
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (allowedList.length > 0 && !safeEmailMatch(req.user.email, allowedList)) {
      await logDenied(req, "email_not_allowlisted");
      res.status(404).json({ error: "Not Found" });
      return;
    }

    // Re-check DB user row for fresh role & 2FA state
    const [dbUser] = await db
      .select({
        id: users.id,
        role: users.role,
        totpEnabled: users.totpEnabled,
      })
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (!dbUser || dbUser.role !== "super_admin") {
      await logDenied(req, "db_role_mismatch");
      res.status(404).json({ error: "Not Found" });
      return;
    }

    const require2fa = process.env.SUPER_ADMIN_REQUIRE_2FA !== "false";
    if (isProd && require2fa && !dbUser.totpEnabled) {
      res.status(403).json({
        error: "2FA setup is required before accessing the owner console.",
        requires2faSetup: true,
      });
      return;
    }

    next();
  });
}

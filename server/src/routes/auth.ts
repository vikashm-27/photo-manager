import crypto from "crypto";
import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { and, eq, isNull, sql } from "drizzle-orm";
import { generateSecret, generateURI, verifySync } from "otplib";
import { z } from "zod";
import { db } from "../db";
import { adminSessions, passwordResetTokens, platformSettings, studios, users } from "../db/schema";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME,
  decryptTotpSecret,
  encryptTotpSecret,
  getAuthCookieOptions,
  hashPassword,
  hashToken,
  signAdminRefreshToken,
  signAdminToken,
  verifyPassword,
  verifyToken,
  type AdminRefreshPayload,
} from "../lib/auth";
import { verifyTurnstileToken } from "../lib/turnstile";
import { requireAdmin, type AuthenticatedRequest } from "../middleware/requireAdmin";

const router = Router();

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "login",
  "signup",
  "www",
  "gallery",
  "static",
]);

const signupRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
  message: { error: "Too many sign-up attempts. Please try again later." },
});

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
  message: { error: "Too many attempts. Please try again in 15 minutes." },
});

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

router.use((req, res, next) => {
  if (req.method !== "POST") {
    next();
    return;
  }
  const origin = req.headers.origin || req.headers.referer;
  if (origin && !allowedOrigins.some((allowed) => origin.startsWith(allowed))) {
    res.status(403).json({ error: "Invalid request origin" });
    return;
  }
  next();
});

const loginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
  totpCode: z.string().trim().optional(),
  turnstileToken: z.string().optional(),
});

const signupSchema = z
  .object({
    studioName: z.string().min(2, "Studio name is required").max(120),
    slug: z
      .string()
      .min(2)
      .max(50)
      .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
      .refine((s) => !RESERVED_SLUGS.has(s), "This studio URL is reserved"),
    name: z.string().min(1, "Your name is required").max(120),
    email: z.string().email("Valid email is required"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must include an uppercase letter")
      .regex(/[a-z]/, "Password must include a lowercase letter")
      .regex(/[0-9]/, "Password must include a number"),
    website: z.string().max(0, "Invalid submission").optional(),
    turnstileToken: z.string().optional(),
  })
  .strict();

async function handleSignup(
  req: import("express").Request,
  res: import("express").Response
) {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken, req.ip);
  if (!turnstileOk) {
    res.status(400).json({ error: "Bot verification failed. Please try again." });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const slug = parsed.data.slug.trim().toLowerCase();

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existingUser) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }

  const [existingStudio] = await db
    .select({ id: studios.id })
    .from(studios)
    .where(eq(studios.slug, slug))
    .limit(1);
  if (existingStudio) {
    res.status(409).json({ error: "This studio subdomain is already taken" });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.password);

  // Enforce global platform settings (signupsEnabled + default limits)
  const [pSettings] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1))
    .limit(1);

  if (pSettings && !pSettings.signupsEnabled) {
    res.status(403).json({
      error: "New studio signups are currently paused. Please try again later.",
    });
    return;
  }

  const defaultStorageLimitBytes =
    pSettings?.defaultStorageLimitBytes ?? 5 * 1024 * 1024 * 1024;
  const defaultEventLimit = pSettings?.defaultEventLimit ?? 3;

  const result = await db.transaction(async (tx) => {
    const [studio] = await tx
      .insert(studios)
      .values({
        name: parsed.data.studioName.trim(),
        slug,
        plan: "trial",
        storageLimitBytes: defaultStorageLimitBytes,
        eventLimit: defaultEventLimit,
      })
      .returning();

    const [user] = await tx
      .insert(users)
      .values({
        studioId: studio.id,
        name: parsed.data.name.trim(),
        email,
        passwordHash,
        role: "admin",
      })
      .returning();

    return { studio, user };
  });

  const tokens = await issueAdminSession(res, {
    id: result.user.id,
    studioId: result.studio.id,
    email: result.user.email,
    name: result.user.name,
    role: result.user.role,
  });

  res.status(201).json({
    user: {
      id: result.user.id,
      studioId: result.studio.id,
      name: result.user.name,
      email: result.user.email,
      role: result.user.role,
    },
    studio: result.studio,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
}

router.post("/signup", signupRateLimiter, handleSignup);
router.post("/register", signupRateLimiter, handleSignup);

async function getStudioTokenVersion(studioId: string | null): Promise<number | undefined> {
  if (!studioId) return undefined;
  const [st] = await db
    .select({ tokenVersion: studios.tokenVersion })
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);
  return st?.tokenVersion;
}

async function issueAdminSession(
  res: import("express").Response,
  user: {
    id: string;
    studioId: string | null;
    email: string;
    name: string;
    role: "admin" | "staff" | "super_admin";
  }
) {
  const sessionId = crypto.randomUUID();
  const tokenVersion = await getStudioTokenVersion(user.studioId);
  const [accessToken, refreshToken] = await Promise.all([
    signAdminToken({ ...user, sessionId, tokenVersion }),
    signAdminRefreshToken(user.id, sessionId),
  ]);

  await db.insert(adminSessions).values({
    id: sessionId,
    userId: user.id,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  res.cookie(ADMIN_COOKIE_NAME, accessToken, getAuthCookieOptions(ACCESS_TTL_MS));
  res.cookie(
    ADMIN_REFRESH_COOKIE_NAME,
    refreshToken,
    getAuthCookieOptions(REFRESH_TTL_MS)
  );

  return { accessToken, refreshToken };
}

router.post("/login", loginRateLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken, req.ip);
  if (!turnstileOk) {
    res.status(400).json({ error: "Bot verification failed. Please try again." });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    res.status(423).json({
      error: "Account temporarily locked due to failed attempts. Try again in 15 minutes.",
    });
    return;
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    const nextAttempts = (user.failedLoginAttempts || 0) + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
    await db
      .update(users)
      .set({
        failedLoginAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MS) : null,
      })
      .where(eq(users.id, user.id));

    res.status(shouldLock ? 423 : 401).json({
      error: shouldLock
        ? "Account locked for 15 minutes after 5 failed attempts."
        : "Invalid email or password",
    });
    return;
  }

  if (user.totpEnabled && user.totpSecretEncrypted) {
    const code = parsed.data.totpCode || "";
    if (!code) {
      res.status(403).json({ error: "2FA code required", requires2fa: true });
      return;
    }
    const secret = decryptTotpSecret(user.totpSecretEncrypted);
    const totpResult = verifySync({ token: code, secret });
    if (!totpResult.valid) {
      res.status(401).json({ error: "Invalid 2FA code" });
      return;
    }
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null })
      .where(eq(users.id, user.id));
  }

  const tokens = await issueAdminSession(res, {
    id: user.id,
    studioId: user.studioId,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.json({
    user: {
      id: user.id,
      studioId: user.studioId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
});

router.post("/refresh", async (req, res) => {
  const refreshToken =
    req.cookies?.[ADMIN_REFRESH_COOKIE_NAME] ||
    (typeof req.body?.refreshToken === "string" ? req.body.refreshToken.trim() : "");
  if (!refreshToken) {
    res.status(401).json({ error: "Refresh token required" });
    return;
  }

  try {
    const payload = await verifyToken<AdminRefreshPayload>(refreshToken);
    if (payload.type !== "admin_refresh" || !payload.sub || !payload.sid) {
      res.status(401).json({ error: "Invalid refresh token" });
      return;
    }

    const [session] = await db
      .select()
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.id, payload.sid),
          eq(adminSessions.userId, payload.sub),
          isNull(adminSessions.revokedAt)
        )
      )
      .limit(1);

    if (
      !session ||
      session.expiresAt.getTime() < Date.now() ||
      session.refreshTokenHash !== hashToken(refreshToken)
    ) {
      res.status(401).json({ error: "Session revoked or expired" });
      return;
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);
    if (!user) {
      res.status(401).json({ error: "User not found" });
      return;
    }

    const tokenVersion = await getStudioTokenVersion(user.studioId);
    const nextRefresh = await signAdminRefreshToken(user.id, session.id);
    const nextAccess = await signAdminToken({
      id: user.id,
      studioId: user.studioId,
      email: user.email,
      name: user.name,
      role: user.role,
      sessionId: session.id,
      tokenVersion,
    });

    await db
      .update(adminSessions)
      .set({
        refreshTokenHash: hashToken(nextRefresh),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      })
      .where(eq(adminSessions.id, session.id));

    res.cookie(ADMIN_COOKIE_NAME, nextAccess, getAuthCookieOptions(ACCESS_TTL_MS));
    res.cookie(
      ADMIN_REFRESH_COOKIE_NAME,
      nextRefresh,
      getAuthCookieOptions(REFRESH_TTL_MS)
    );
    res.json({ ok: true, accessToken: nextAccess, refreshToken: nextRefresh });
  } catch {
    res.status(401).json({ error: "Refresh token expired or invalid" });
  }
});

router.post("/logout", async (req, res) => {
  const refreshToken =
    req.cookies?.[ADMIN_REFRESH_COOKIE_NAME] ||
    (typeof req.body?.refreshToken === "string" ? req.body.refreshToken.trim() : "");
  if (refreshToken) {
    try {
      const payload = await verifyToken<AdminRefreshPayload>(refreshToken);
      if (payload.sid) {
        await db
          .update(adminSessions)
          .set({ revokedAt: new Date() })
          .where(eq(adminSessions.id, payload.sid));
      }
    } catch {
      // Clear cookies even if token is expired
    }
  }
  res.clearCookie(ADMIN_COOKIE_NAME, getAuthCookieOptions(0));
  res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, getAuthCookieOptions(0));
  res.json({ ok: true });
});

async function handleLogoutAll(req: AuthenticatedRequest, res: import("express").Response) {
  await db
    .update(adminSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(adminSessions.userId, req.user!.id), isNull(adminSessions.revokedAt)));

  if (req.user?.studioId) {
    await db
      .update(studios)
      .set({ tokenVersion: sql`${studios.tokenVersion} + 1` })
      .where(eq(studios.id, req.user.studioId));
  }

  res.clearCookie(ADMIN_COOKIE_NAME, getAuthCookieOptions(0));
  res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, getAuthCookieOptions(0));
  res.json({ ok: true });
}

router.post("/revoke-all", requireAdmin, handleLogoutAll);
router.post("/logout-all", requireAdmin, handleLogoutAll);

router.post("/2fa/setup", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const secret = generateSecret();
  const otpauthUrl = generateURI({
    issuer: "Mementa",
    label: req.user!.email,
    secret,
  });
  await db
    .update(users)
    .set({ totpSecretEncrypted: encryptTotpSecret(secret), totpEnabled: false })
    .where(eq(users.id, req.user!.id));

  res.json({ otpauthUrl, secret });
});

router.post("/2fa/verify", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const code = String(req.body?.code || "").trim();
  if (!code) {
    res.status(400).json({ error: "2FA code is required" });
    return;
  }
  const [user] = await db
    .select({ totpSecretEncrypted: users.totpSecretEncrypted })
    .from(users)
    .where(eq(users.id, req.user!.id))
    .limit(1);

  if (!user?.totpSecretEncrypted) {
    res.status(400).json({ error: "2FA setup has not been started" });
    return;
  }

  const secret = decryptTotpSecret(user.totpSecretEncrypted);
  const totpResult = verifySync({ token: code, secret });
  if (!totpResult.valid) {
    res.status(401).json({ error: "Invalid 2FA code" });
    return;
  }

  await db
    .update(users)
    .set({ totpEnabled: true })
    .where(eq(users.id, req.user!.id));

  if (req.user?.studioId) {
    await db
      .update(studios)
      .set({ tokenVersion: sql`${studios.tokenVersion} + 1` })
      .where(eq(studios.id, req.user.studioId));
  }

  await issueAdminSession(res, req.user!);
  res.json({ ok: true, totpEnabled: true });
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
  message: { error: "Too many reset requests. Please try again in 15 minutes." },
});

router.post("/forgot-password", forgotPasswordLimiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  // Always return a generic success message to prevent email enumeration
  const genericResponse = {
    ok: true,
    message: "If an account exists for that email, a password reset link has been sent.",
  };

  try {
    const [user] = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      res.json(genericResponse);
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const frontendUrl = (process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || "http://localhost:5173")
      .split(",")[0]
      .trim()
      .replace(/\/$/, "");
    const resetLink = `${frontendUrl}/admin/reset-password?token=${rawToken}`;

    const resendKey = process.env.RESEND_API_KEY;
    const emailFrom = process.env.EMAIL_FROM || process.env.FROM_EMAIL || "noreply@mementa.com";
    if (resendKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [user.email],
          subject: "Reset your Mementa password",
          html: `<p>Hi ${user.name},</p><p>Click the link below to reset your password (expires in 30 minutes):</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you didn't request this, you can safely ignore this email.</p>`,
        }),
      }).catch(() => undefined);
    } else {
      console.log(`[DEV] Password reset link for ${user.email}: ${resetLink}`);
    }
  } catch (err) {
    console.error("Forgot password error:", err);
  }

  res.json(genericResponse);
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, "Reset token is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must include an uppercase letter")
    .regex(/[a-z]/, "Password must include a lowercase letter")
    .regex(/[0-9]/, "Password must include a number"),
});

router.post("/reset-password", forgotPasswordLimiter, async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const tokenHash = hashToken(parsed.data.token.trim());
  const [record] = await db
    .select()
    .from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.usedAt)))
    .limit(1);

  if (!record || record.expiresAt.getTime() < Date.now()) {
    res.status(400).json({ error: "Reset link is invalid or has expired." });
    return;
  }

  const [user] = await db
    .select({ id: users.id, studioId: users.studioId })
    .from(users)
    .where(eq(users.id, record.userId))
    .limit(1);

  if (!user) {
    res.status(400).json({ error: "Account not found." });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.password);

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, failedLoginAttempts: 0, lockedUntil: null })
      .where(eq(users.id, user.id));

    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, record.id));

    await tx
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(adminSessions.userId, user.id), isNull(adminSessions.revokedAt)));

    if (user.studioId) {
      await tx
        .update(studios)
        .set({ tokenVersion: sql`${studios.tokenVersion} + 1` })
        .where(eq(studios.id, user.studioId));
    }
  });

  res.clearCookie(ADMIN_COOKIE_NAME, getAuthCookieOptions(0));
  res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, getAuthCookieOptions(0));
  res.json({ ok: true, message: "Password reset successfully. You can now sign in." });
});

router.get("/me", requireAdmin, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

export default router;

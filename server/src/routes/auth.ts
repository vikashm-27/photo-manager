import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { users } from "../db/schema";
import {
  ADMIN_COOKIE_NAME,
  getAuthCookieOptions,
  signAdminToken,
  verifyPassword,
} from "../lib/auth";
import { requireAdmin, type AuthenticatedRequest } from "../middleware/requireAdmin";

const router = Router();

const loginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const token = await signAdminToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.cookie(ADMIN_COOKIE_NAME, token, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));
  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, getAuthCookieOptions(0));
  res.json({ ok: true });
});

router.get("/me", requireAdmin, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

export default router;

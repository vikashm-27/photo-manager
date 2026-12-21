import type { Request, Response, NextFunction } from "express";
import {
  ADMIN_COOKIE_NAME,
  verifyToken,
  type AdminTokenPayload,
} from "../lib/auth";

export interface AuthenticatedRequest extends Request {
  studioId?: string;
  user?: {
    id: string;
    studioId: string | null;
    email: string;
    name: string;
    role: "admin" | "staff" | "super_admin";
  };
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const payload = await verifyToken<AdminTokenPayload>(token);
    if (payload.type !== "admin" || !payload.sub) {
      res.status(401).json({ error: "Invalid session" });
      return;
    }

    if (payload.role !== "super_admin" && !payload.studioId) {
      res.status(401).json({ error: "Studio context missing from session" });
      return;
    }

    req.studioId = payload.studioId ?? undefined;
    req.user = {
      id: payload.sub,
      studioId: payload.studioId ?? null,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
    next();
  } catch {
    res.status(401).json({ error: "Session expired or invalid" });
  }
}

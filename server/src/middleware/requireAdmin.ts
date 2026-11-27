import type { Request, Response, NextFunction } from "express";
import {
  ADMIN_COOKIE_NAME,
  verifyToken,
  type AdminTokenPayload,
} from "../lib/auth";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
    role: "admin" | "staff";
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

    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
    next();
  } catch {
    res.status(401).json({ error: "Session expired or invalid" });
  }
}

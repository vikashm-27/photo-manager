import type { NextFunction, Response } from "express";
import { requireAdmin, type AuthenticatedRequest } from "./requireAdmin";

export async function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAdmin(req, res, () => {
    if (req.user?.role !== "super_admin") {
      res.status(403).json({ error: "Super admin access required" });
      return;
    }

    const allowedEmail = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
    if (allowedEmail && req.user.email.trim().toLowerCase() !== allowedEmail) {
      res.status(403).json({ error: "Super admin access restricted to platform owner" });
      return;
    }

    next();
  });
}

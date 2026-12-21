import type { Request, Response, NextFunction } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { events } from "../db/schema";
import {
  GALLERY_COOKIE_NAME,
  verifyToken,
  type GalleryTokenPayload,
} from "../lib/auth";

export interface GalleryRequest extends Request {
  gallery?: {
    eventId: string;
    slug: string;
  };
}

export async function requireGallerySession(
  req: GalleryRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
  const token = req.cookies?.[GALLERY_COOKIE_NAME] || bearerToken;
  const slug = String(req.params.slug || "");

  if (!token) {
    res.status(401).json({ error: "Gallery password required" });
    return;
  }

  try {
    const payload = await verifyToken<GalleryTokenPayload>(token);
    if (
      payload.type !== "gallery" ||
      !payload.eventId ||
      (slug && payload.slug !== slug)
    ) {
      res.status(401).json({ error: "Invalid gallery session" });
      return;
    }

    // Instant PIN revocation check against events.pin_version
    const [ev] = await db
      .select({ pinVersion: events.pinVersion })
      .from(events)
      .where(eq(events.id, payload.eventId))
      .limit(1);

    if (
      !ev ||
      (payload.pinVersion !== undefined && payload.pinVersion !== ev.pinVersion)
    ) {
      res.status(401).json({ error: "Gallery PIN changed. Please re-enter PIN." });
      return;
    }

    req.gallery = {
      eventId: payload.eventId,
      slug: payload.slug,
    };
    next();
  } catch {
    res.status(401).json({ error: "Gallery session expired" });
  }
}

import type { Request, Response, NextFunction } from "express";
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
  const token = req.cookies?.[GALLERY_COOKIE_NAME];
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

    req.gallery = {
      eventId: payload.eventId,
      slug: payload.slug,
    };
    next();
  } catch {
    res.status(401).json({ error: "Gallery session expired" });
  }
}

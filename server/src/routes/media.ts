import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { Router } from "express";
import {
  ADMIN_COOKIE_NAME,
  GALLERY_COOKIE_NAME,
  verifyToken,
  type AdminTokenPayload,
  type GalleryTokenPayload,
} from "../lib/auth";
import { getR2Object, isR2Configured } from "../lib/r2";

const router = Router();

async function serveMedia(
  req: import("express").Request,
  res: import("express").Response,
  studioId: string | null,
  eventId: string,
  folderType: string,
  filename: string
) {
  if (
    (studioId && !/^[0-9a-fA-F-]+$/.test(studioId)) ||
    !/^[0-9a-fA-F-]+$/.test(eventId) ||
    (folderType !== "thumbs" && folderType !== "previews") ||
    !filename ||
    filename.includes("..")
  ) {
    res.status(404).send("Not Found");
    return;
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
  const queryToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
  const token =
    req.cookies?.[GALLERY_COOKIE_NAME] ||
    req.cookies?.[ADMIN_COOKIE_NAME] ||
    bearerToken ||
    queryToken;
  if (!token) {
    res.status(403).send("Forbidden");
    return;
  }

  try {
    const payload = await verifyToken<AdminTokenPayload | GalleryTokenPayload>(token);
    const studioMatches = !studioId || !payload.studioId || payload.studioId === studioId;
    const isAuthorized =
      studioMatches &&
      (payload.type === "admin" ||
        (payload.type === "gallery" && payload.eventId === eventId));
    if (!isAuthorized) {
      res.status(403).send("Forbidden");
      return;
    }
  } catch {
    res.status(403).send("Forbidden");
    return;
  }

  const objectKey = studioId
    ? `studios/${studioId}/events/${eventId}/${folderType}/${filename}`
    : `events/${eventId}/${folderType}/${filename}`;

  // Serve from local-media directory if present (useful for local sample/test events)
  const localPath = path.resolve(process.cwd(), "local-media", objectKey);
  if (fs.existsSync(localPath)) {
    const ext = path.extname(localPath).toLowerCase();
    res.setHeader(
      "Content-Type",
      ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".png"
          ? "image/png"
          : "image/webp"
    );
    res.setHeader("Cache-Control", "private, max-age=3600");
    fs.createReadStream(localPath).pipe(res);
    return;
  }

  if (!isR2Configured()) {
    res.status(503).send("R2 not configured");
    return;
  }

  try {
    const obj = await getR2Object(objectKey);
    if (!obj.Body) {
      res.status(404).send("Not Found");
      return;
    }

    res.setHeader("Content-Type", obj.ContentType || "image/webp");
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (obj.ETag) {
      res.setHeader("ETag", obj.ETag);
    }

    const body = obj.Body as Readable;
    body.on("error", (streamErr) => {
      console.error("Media stream error:", streamErr);
      if (!res.headersSent) {
        res.status(500).end("Failed to stream media");
      } else {
        res.end();
      }
    });
    res.on("close", () => {
      if (!res.writableEnded && typeof body.destroy === "function") {
        body.destroy();
      }
    });
    body.pipe(res);
  } catch (err: unknown) {
    const statusCode = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (statusCode === 404) {
      res.status(404).send("Not Found");
      return;
    }
    console.error("Media proxy error:", err);
    res.status(500).send("Failed to load media");
  }
}

router.get("/studios/:studioId/events/:eventId/:folderType/:filename", async (req, res) => {
  const { studioId, eventId, folderType, filename } = req.params;
  await serveMedia(req, res, studioId, eventId, folderType, filename);
});

router.get("/events/:eventId/:folderType/:filename", async (req, res) => {
  const { eventId, folderType, filename } = req.params;
  await serveMedia(req, res, null, eventId, folderType, filename);
});

export default router;

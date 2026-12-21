import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import type { CookieOptions } from "express";

export const ADMIN_COOKIE_NAME = "admin_session";
export const ADMIN_REFRESH_COOKIE_NAME = "admin_refresh";
export const GALLERY_COOKIE_NAME = "gallery_session";

export const JWT_ISSUER = "mementa-api";
export const JWT_AUDIENCE = "mementa-web";

export interface AdminTokenPayload extends JWTPayload {
  type: "admin";
  sub: string;
  studioId: string | null;
  email: string;
  name: string;
  role: "admin" | "staff" | "super_admin";
  sid?: string;
  tokenVersion?: number;
}

export interface AdminRefreshPayload extends JWTPayload {
  type: "admin_refresh";
  sub: string;
  sid: string;
}

export interface GalleryTokenPayload extends JWTPayload {
  type: "gallery";
  studioId: string | null;
  eventId: string;
  slug: string;
  pinVersion?: number;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  return new TextEncoder().encode(secret);
}

export async function signAdminToken(user: {
  id: string;
  studioId: string | null;
  email: string;
  name: string;
  role: "admin" | "staff" | "super_admin";
  sessionId?: string;
  tokenVersion?: number;
}): Promise<string> {
  return new SignJWT({
    type: "admin",
    studioId: user.studioId,
    email: user.email,
    name: user.name,
    role: user.role,
    ...(user.sessionId ? { sid: user.sessionId } : {}),
    ...(user.tokenVersion !== undefined ? { tokenVersion: user.tokenVersion } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecretKey());
}

export async function signAdminRefreshToken(
  userId: string,
  sessionId: string
): Promise<string> {
  return new SignJWT({
    type: "admin_refresh",
    sid: sessionId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function signGalleryToken(gallery: {
  studioId: string | null;
  eventId: string;
  slug: string;
  pinVersion?: number;
}): Promise<string> {
  return new SignJWT({
    type: "gallery",
    studioId: gallery.studioId,
    eventId: gallery.eventId,
    slug: gallery.slug,
    ...(gallery.pinVersion !== undefined ? { pinVersion: gallery.pinVersion } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(gallery.eventId)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecretKey());
}

export async function verifyToken<T extends JWTPayload>(token: string): Promise<T> {
  const { payload } = await jwtVerify(token, getSecretKey(), {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  return payload as T;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getAesKey(): Buffer {
  const secret = process.env.JWT_SECRET || "";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptTotpSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptTotpSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Invalid encrypted TOTP secret");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getAesKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function getAuthCookieOptions(maxAgeMs: number): CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  const hasCustomDomain = Boolean(isProd && process.env.COOKIE_DOMAIN);
  return {
    httpOnly: true,
    sameSite: isProd && !hasCustomDomain ? "none" : "lax",
    secure: isProd,
    path: "/",
    maxAge: maxAgeMs,
    ...(hasCustomDomain ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

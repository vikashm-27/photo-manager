import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import type { CookieOptions } from "express";

export const ADMIN_COOKIE_NAME = "admin_session";
export const GALLERY_COOKIE_NAME = "gallery_session";

export interface AdminTokenPayload extends JWTPayload {
  type: "admin";
  sub: string;
  email: string;
  name: string;
  role: "admin" | "staff";
}

export interface GalleryTokenPayload extends JWTPayload {
  type: "gallery";
  eventId: string;
  slug: string;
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
  email: string;
  name: string;
  role: "admin" | "staff";
}): Promise<string> {
  return new SignJWT({
    type: "admin",
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function signGalleryToken(gallery: {
  eventId: string;
  slug: string;
}): Promise<string> {
  return new SignJWT({
    type: "gallery",
    eventId: gallery.eventId,
    slug: gallery.slug,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(gallery.eventId)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function verifyToken<T extends JWTPayload>(token: string): Promise<T> {
  const { payload } = await jwtVerify(token, getSecretKey());
  return payload as T;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function getAuthCookieOptions(maxAgeMs: number): CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: maxAgeMs,
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

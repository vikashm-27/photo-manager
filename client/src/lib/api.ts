export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
export const MEDIA_BASE = import.meta.env.VITE_MEDIA_URL || "";

export function setGalleryToken(slug: string, token: string): void {
  try {
    sessionStorage.setItem(`gallery_token_${slug}`, token);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getGalleryToken(slug: string): string | null {
  try {
    return sessionStorage.getItem(`gallery_token_${slug}`);
  } catch {
    return null;
  }
}

export function buildMediaUrl(key: string, slug?: string): string {
  if (!MEDIA_BASE) return "";
  const base = `${MEDIA_BASE}/${key}`;
  if (!slug) return base;
  const token = getGalleryToken(slug);
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const galleryMatch = path.match(/^\/gallery\/([^/?]+)/);
  const galleryToken = galleryMatch ? getGalleryToken(galleryMatch[1]) : null;
  const authHeaders: Record<string, string> = galleryToken
    ? { Authorization: `Bearer ${galleryToken}` }
    : {};

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff" | "super_admin";
}

export interface FolderItem {
  id: string;
  eventId: string;
  name: string;
  sortOrder: number;
}

export interface EventItem {
  id: string;
  slug: string;
  name: string;
  clientName: string;
  eventDate: string | null;
  selectionLimit: number;
  galleryPasscode?: string | null;
  watermarkEnabled: boolean;
  status: "draft" | "ready" | "submitted" | "locked";
  expiresAt: string | null;
  createdAt: string;
  coverPhotoKey?: string | null;
  photoCount: number;
  selectionCount: number;
  folders: FolderItem[];
}

export interface PhotoItem {
  id: string;
  eventId: string;
  folderId: string | null;
  originalFilename: string;
  thumbKey: string;
  previewKey: string;
  width: number;
  height: number;
  blurhash: string;
  fileSizeBytes: number;
  status: "uploading" | "ready" | "failed";
  createdAt: string;
}

export interface PresignItemResponse {
  clientId: string;
  duplicate: boolean;
  photoId?: string;
  thumbKey?: string;
  previewKey?: string;
  thumbUploadUrl?: string;
  previewUploadUrl?: string;
}

export interface GalleryMeta {
  id: string;
  slug: string;
  name: string;
  clientName: string;
  eventDate: string | null;
  selectionLimit: number;
  status: "draft" | "ready" | "submitted" | "locked";
  expiresAt: string | null;
  totalPhotos: number;
  totalSelected: number;
  folders: FolderItem[];
}

export interface GalleryPhoto {
  id: string;
  folderId: string | null;
  originalFilename: string;
  thumbKey: string;
  previewKey: string;
  width: number;
  height: number;
  blurhash: string;
  createdAt: string;
  isSelected: boolean;
  commentCount: number;
}

export interface GalleryComment {
  id: string;
  photoId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

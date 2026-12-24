export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
export const MEDIA_BASE = import.meta.env.VITE_MEDIA_URL || "";

const ADMIN_ACCESS_KEY = "mementa_admin_access_token";
const ADMIN_REFRESH_KEY = "mementa_admin_refresh_token";

export function setAdminTokens(accessToken?: string, refreshToken?: string): void {
  try {
    if (accessToken) localStorage.setItem(ADMIN_ACCESS_KEY, accessToken);
    if (refreshToken) localStorage.setItem(ADMIN_REFRESH_KEY, refreshToken);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getAdminAccessToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_ACCESS_KEY);
  } catch {
    return null;
  }
}

export function getAdminRefreshToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_REFRESH_KEY);
  } catch {
    return null;
  }
}

export function clearAdminTokens(): void {
  try {
    localStorage.removeItem(ADMIN_ACCESS_KEY);
    localStorage.removeItem(ADMIN_REFRESH_KEY);
  } catch {
    // Ignore storage errors
  }
}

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
  const token = slug ? getGalleryToken(slug) : getAdminAccessToken();
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshAdminToken(): Promise<boolean> {
  const refreshToken = getAdminRefreshToken();
  if (!refreshToken) return false;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clearAdminTokens();
        return false;
      }
      const data = await res.json().catch(() => ({}));
      if (data.accessToken) {
        setAdminTokens(data.accessToken, data.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  isRetry = false
): Promise<T> {
  const galleryMatch = path.match(/^\/gallery\/([^/?]+)/);
  const token = galleryMatch
    ? getGalleryToken(galleryMatch[1])
    : getAdminAccessToken();
  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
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

  if (
    res.status === 401 &&
    !isRetry &&
    !galleryMatch &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/signup") &&
    !path.includes("/auth/register") &&
    !path.includes("/auth/refresh")
  ) {
    const refreshed = await tryRefreshAdminToken();
    if (refreshed) {
      return apiFetch<T>(path, options, true);
    }
  }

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
  coverPhotoId?: string | null;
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
  coverPhotoKey?: string | null;
  studioName?: string | null;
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

export interface Env {
  MEDIA_BUCKET: R2Bucket;
  JWT_SECRET: string;
}

interface SessionPayload {
  type?: "admin" | "gallery";
  eventId?: string;
  exp?: number;
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function base64UrlToUint8Array(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyHs256Jwt(token: string, secret: string): Promise<SessionPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = base64UrlToUint8Array(sigB64);
    const valid = await crypto.subtle.verify("HMAC", key, sig, data);
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(payloadJson) as SessionPayload;

    if (payload.exp && Date.now() / 1000 > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    // Expected path: /events/{eventId}/{thumbs|previews}/{filename}
    const match = url.pathname.match(
      /^\/events\/([0-9a-fA-F-]+)\/(thumbs|previews)\/([^/]+)$/
    );
    if (!match) {
      return new Response("Not Found", { status: 404 });
    }

    const [, eventId, folderType, filename] = match;
    const objectKey = `events/${eventId}/${folderType}/${filename}`;

    // 1. Verify gallery_session or admin_session cookie
    const cookies = parseCookies(request.headers.get("Cookie"));
    const token = cookies["gallery_session"] || cookies["admin_session"];
    if (!token || !env.JWT_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }

    const payload = await verifyHs256Jwt(token, env.JWT_SECRET);
    if (!payload) {
      return new Response("Forbidden", { status: 403 });
    }

    const isAuthorized =
      payload.type === "admin" ||
      (payload.type === "gallery" && payload.eventId === eventId);

    if (!isAuthorized) {
      return new Response("Forbidden", { status: 403 });
    }

    // 2. Check Cloudflare edge cache (normalized key without query/cookie variance)
    const cache = caches.default;
    const cacheKey = new Request(`https://cache.internal/${objectKey}`, {
      method: "GET",
    });

    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("Cache-Control", "private, max-age=31536000, immutable");
      headers.set("X-Edge-Cache", "HIT");
      return new Response(request.method === "HEAD" ? null : cached.body, {
        status: 200,
        headers,
      });
    }

    // 3. Cache miss: fetch from private R2 bucket
    const obj = await env.MEDIA_BUCKET.get(objectKey);
    if (!obj) {
      return new Response("Not Found", { status: 404 });
    }

    const contentType = obj.httpMetadata?.contentType || "image/webp";

    // Store copy in edge cache with `public` header (Cloudflare edge cache ignores `private`)
    const [edgeBody, browserBody] = obj.body.tee();

    const edgeResponse = new Response(edgeBody, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "ETag": obj.httpEtag,
      },
    });
    ctx.waitUntil(cache.put(cacheKey, edgeResponse));

    // Return `private` header to browser (0ms local disk cache, view-only without Content-Disposition: attachment)
    return new Response(request.method === "HEAD" ? null : browserBody, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=31536000, immutable",
        "ETag": obj.httpEtag,
        "X-Content-Type-Options": "nosniff",
        "X-Edge-Cache": "MISS",
      },
    });
  },
};

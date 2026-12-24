export interface Env {
  MEDIA_BUCKET: R2Bucket;
  JWT_SECRET: string;
  ALLOWED_ORIGIN?: string;
}

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const reqOrigin = request.headers.get("Origin");
  if (!reqOrigin) return {};

  const allowedList = (env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const isAllowed =
    allowedList.length > 0
      ? allowedList.includes(reqOrigin)
      : reqOrigin.startsWith("https://") || reqOrigin.startsWith("http://localhost");

  if (!isAllowed) return {};

  return {
    "Access-Control-Allow-Origin": reqOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
  };
}

interface SessionPayload {
  type?: "admin" | "gallery";
  studioId?: string | null;
  eventId?: string;
  iss?: string;
  aud?: string;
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
    if (payload.iss && payload.iss !== "mementa-api") {
      return null;
    }
    if (payload.aud && payload.aud !== "mementa-web") {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const corsHeaders = getCorsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders,
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    // Expected path: /studios/{studioId}/events/{eventId}/{thumbs|previews}/{filename}
    // Also supports legacy /events/{eventId}/{thumbs|previews}/{filename}
    const studioMatch = url.pathname.match(
      /^\/studios\/([0-9a-fA-F-]+)\/events\/([0-9a-fA-F-]+)\/(thumbs|previews)\/([^/]+)$/
    );
    const legacyMatch = !studioMatch
      ? url.pathname.match(/^\/events\/([0-9a-fA-F-]+)\/(thumbs|previews)\/([^/]+)$/)
      : null;

    if (!studioMatch && !legacyMatch) {
      return new Response("Not Found", { status: 404 });
    }

    const studioId = studioMatch ? studioMatch[1] : null;
    const eventId = studioMatch ? studioMatch[2] : legacyMatch![1];
    const folderType = studioMatch ? studioMatch[3] : legacyMatch![2];
    const filename = studioMatch ? studioMatch[4] : legacyMatch![3];
    const objectKey = studioId
      ? `studios/${studioId}/events/${eventId}/${folderType}/${filename}`
      : `events/${eventId}/${folderType}/${filename}`;

    // 1. Verify gallery_session or admin_session via cookie, Authorization: Bearer, or ?token=
    const cookies = parseCookies(request.headers.get("Cookie"));
    const authHeader = request.headers.get("Authorization");
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
    const queryToken = url.searchParams.get("token")?.trim() || "";
    const token =
      cookies["gallery_session"] ||
      cookies["admin_session"] ||
      bearerToken ||
      queryToken;
    if (!token || !env.JWT_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }

    const payload = await verifyHs256Jwt(token, env.JWT_SECRET);
    if (!payload) {
      return new Response("Forbidden", { status: 403 });
    }

    const studioMatches = !studioId || !payload.studioId || payload.studioId === studioId;
    const isAuthorized =
      studioMatches &&
      (payload.type === "admin" ||
        (payload.type === "gallery" && payload.eventId === eventId));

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
      headers.set("Cache-Control", "private, max-age=3600");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("X-Edge-Cache", "HIT");
      for (const [k, v] of Object.entries(corsHeaders)) {
        headers.set(k, v);
      }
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

    // Return `private` header to browser (view-only without Content-Disposition: attachment)
    return new Response(request.method === "HEAD" ? null : browserBody, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "ETag": obj.httpEtag,
        "X-Edge-Cache": "MISS",
        ...corsHeaders,
      },
    });
  },
};

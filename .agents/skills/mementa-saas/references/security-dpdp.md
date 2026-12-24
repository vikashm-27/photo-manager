# Mementa Security & India DPDP Privacy Reference

Follow these mandatory security and India DPDP compliance rules across `server/`, `worker-cdn/`, `face-worker/`, and `client/`. (Full substantive DPDP Rules 2025 duties and penalties take effect on **13 May 2027**.)

## 1. Multi-Tenant Isolation (`server/`)
- **Scope Every Studio Query:** Every database read, update, and delete on studio-owned tables (`events`, `event_collections`, `photos`, `selections`, `guest_leads`) MUST filter explicitly by `studio_id = req.studio.id` from the verified session—never trust a `studio_id` sent in `req.body` or `req.query`.
- **Event Ownership Checks:** Before returning presigned upload URLs, exporting RAW scripts, or deleting photos, verify that the target `event_id` belongs to `req.studio.id`.

## 2. Auth, Cookies & Rate Limiting
- **Cookies:** Issue studio and gallery session tokens in `HttpOnly`, `Secure` (when `NODE_ENV === 'production'`), `SameSite=Lax` (or `None; Secure` only when frontend and backend are on separate cross-site domains like `.pages.dev` and `.onrender.com`). Leave `COOKIE_DOMAIN` unset on platform subdomains (`.pages.dev`, `.onrender.com`); only set `.mementa.in` / `.mementa.com` after attaching a shared custom domain.
- **Immediate Revocation:** Validate `token_version` (for studio logout/password reset) and `pin_version` (when a studio rotates a gallery PIN) so old JWTs stop working immediately.
- **Shared Secret Sync:** Keep `JWT_SECRET` strictly in environment secrets (never committed, never logged) and synced identically between Render (`server/`) and Cloudflare (`worker-cdn/`).
- **Abuse Protection:** Apply strict rate limiting (and Cloudflare Turnstile verification where configured) on `/api/auth/login`, `/api/auth/signup`, `/api/g/:slug/unlock`, and `/api/g/:slug/face-search`. **Never** rate-limit `GET /health` so Render health probes do not fail.

## 3. Storage & RAW Export Hardening
- **Verify Actual Object Size on Confirm:** When confirming a completed R2 upload, issue an R2 `HeadObject` check on the server to read the real `ContentLength` and MIME type before inserting into `photos` and incrementing studio storage—never trust client-reported `size_bytes`.
- **Sanitize Filenames Against Command Injection:** Before generating `.bat` (Windows), `.sh` (macOS), or `.csv` RAW album export scripts, strictly validate every `original_filename` against an allowlist (`^[A-Za-z0-9._ -]+$` with no `..`, `/`, `\`, `$`, `` ` ``, `&`, `|`, `;`, `%`, `!`, or quotes). Reject or strip unsafe characters and prefix CSV cells starting with `=`, `+`, `-`, or `@` to prevent formula injection.
- **Strict R2 CORS:** Restrict R2 CORS `AllowedOrigins` strictly to your live `CLIENT_ORIGIN` (no wildcard `*` in production).

## 4. Face AI & India DPDP Act Compliance
- **RAM-Only Guest Selfies:** Guest selfie images sent to `face-worker/` MUST be processed strictly in memory to compute the temporary face embedding and discarded immediately after matching. **Never** write guest selfies to disk, Cloudflare R2, Neon, or application logs.
- **Lock Down `face-worker/`:** Require a shared secret header (`X-API-Key: process.env.FACE_WORKER_API_KEY`) on every Hugging Face Space `face-worker/` endpoint so external callers cannot abuse or scrape your inference worker.
- **Unbundled Informed Consent (DPDP Rule 3):** Display a clear, plain-language consent notice directly inside the `"Find My Photos"` selfie modal (stating that the selfie is used solely to match wedding photos in RAM and is never stored) and before optional guest lead capture. Do not bundle consent with unrelated actions.
- **Right to Erasure & Retention:** Provide a working 1-click deletion workflow for individual photos, face embeddings (`pgvector` rows), guest leads, and entire events—cascading cleanly across Neon PostgreSQL and Cloudflare R2 objects.
- **Incident Readiness:** Log security and auth anomalies as structured JSON via `pino` (stripping secrets, JWTs, PINs, and raw PII) to support DPDP's 72-hour breach notification duty and India's 6-hour CERT-In incident reporting requirement.

## 5. Do Not
- Do NOT log `JWT_SECRET`, `DATABASE_URL`, `R2_SECRET_ACCESS_KEY`, guest PINs, or base64 selfie buffers.
- Do NOT interpolate raw filenames from the database into shell or batch scripts without strict allowlist validation.
- Do NOT persist guest selfies anywhere or allow unauthenticated calls to `face-worker/`.

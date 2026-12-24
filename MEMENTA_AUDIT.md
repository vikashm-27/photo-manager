# Mementa — Read-Only Codebase Audit

> Generated from the live workspace (read-only audit; no application code, configs, or migrations modified). No secret values are included — environment variable **names only**.

Note on directory naming: the face-recognition Python service directory in this repository is named `face-indexer/` (no `face-worker/` directory exists).

---

## 1. Landing Page & Marketing Content (`client/`)

Active landing page route (`/`) renders `client/src/pages/public/Landing.tsx`. *(A separate unused `client/src/pages/marketing/LandingPage.tsx` also exists in the repo.)*

### `client/index.html` & `client/public/`
- **`<title>`:** `Mementa — Curated Event Galleries`
- **Favicon:** `<link rel="icon" type="image/png" href="/favicon.png" />` and `<link rel="apple-touch-icon" href="/favicon.png" />` (file in `client/public/favicon.png`; old Vite `favicon.svg` removed)
- **Theme Color:** `#FAF9F6`
- **Open Graph / Twitter Meta Tags:**
  - `og:title` / `twitter:title`: `Mementa — Client Photo Gallery`
  - `og:description` / `twitter:description`: `View and select your favourite event photographs.`
  - `og:type`: `website`
  - `og:image` / `twitter:image`: `https://gallery.mementa.com/og-cover.jpg` *(placeholder custom-domain URL — `gallery.mementa.com` is not yet connected)*
  - `twitter:card`: `summary_large_image`
- **Google Fonts loaded:** `Fraunces` (serif display), `Plus Jakarta Sans` (body sans), `JetBrains Mono` (monospace)
- **Logo implementation:** Horizontal wordmark image `/mementa-logo.png` (`mix-blend-multiply` on cream/white header and footer)

### Navbar (`<header>` in `Landing.tsx`)
- **Logo:** `<Link to="/">` wrapping `<img src="/mementa-logo.png" alt="Mementa" />`
- **Center Nav Links (desktop `md:flex`):**
  - `Features` (`#features`)
  - `Workflow` (`#workflow`)
  - `Pricing` (`#pricing`)
- **Right Auth CTAs:**
  - `Sign In` (`/admin/login`)
  - `Start Free` (`/admin/signup`)

### Sections (Top-to-Bottom Order)
1. **Editorial Hero:**
   - **Eyebrow Badge:** `Editorial Client Proofing`
   - **Hero Headline:** `Timeless galleries, effortless album selection.` (`effortless` in italic muted tone)
   - **Subheadline:** `Private, PIN-protected wedding galleries with sub-second AI face search and 1-click RAW album export.`
   - **Gallery Code Form:** Input placeholder `Enter gallery code` + CTA button `Open Gallery →` (navigates to `/g/{code}`)
   - **Studio Link:** `Are you a wedding studio? Create your free studio →` (`/admin/signup`)
   - **Right Visual:** 3D tilt-interactive stacked gallery card (`/images/hero-wedding.jpg`) labeled `Private Collection` / `The Wedding Edit`, heart badge, `3,000+ Photos`, `450 Selected`
2. **Feature Grid (`#features` — "Built for Indian Weddings"):**
   - Headline: `Crafted for speed, privacy, and zero clutter.`
   - **01 Browser-Side Speed:** `Upload 500+ wedding photos in minutes with automatic RAW skipping and WebP optimization.`
   - **02 Instant Face Search:** `Guests snap a selfie to find every photo they appear in—selfies are never stored.`
   - **03 1-Click RAW Export:** `Export a .bat / .sh script that copies the client's hearted RAW files straight from your studio drive.`
   - **04 Private by Default:** `PIN-locked galleries, zero public bucket links, and custom studio branding.`
3. **Pricing Section (`#pricing` / `#workflow` — "Transparent Pricing"):**
   - Headline: `Start free, scale with your studio.`
   - **Starter (Free Pilot) — `₹0 / month`:** Up to 3 active events; 5 GB WebP gallery storage; AI Face Search & RAW export. CTA: `Start Free Pilot` (`/admin/signup`)
   - **Pro Studio — `₹1,499 / month`:** Unlimited wedding events; 100 GB WebP gallery storage; Custom domain & priority support. CTA: `Create Pro Studio` (`/admin/signup`)
   - *Note:* No FAQ section exists on `Landing.tsx`.
4. **Footer:**
   - Logo: `/mementa-logo.png`
   - Links: `Client Access` (`#`), `Studio Sign In` (`/admin/login`), `Create Studio` (`/admin/signup`)
   - Copyright: `© {year} Mementa`

---

## 2. Complete Frontend Screen & Feature Map (`client/src/`)

| Route | Component | Auth | Working Features | Hardcoded / Placeholder / Missing |
|---|---|---|---|---|
| `/` | `pages/public/Landing.tsx` | Public | Gallery code jump (`/g/:slug`), 3D tilt hero card, nav anchors, pricing cards | `Client Access` footer link points to `#`; no FAQ section; no live checkout (CTAs go to `/admin/signup`); unused `pages/marketing/LandingPage.tsx` still in repo |
| `/login`, `/admin/login` | `pages/admin/Login.tsx` | Public | Email/password login, optional 2FA TOTP step, stores JWT `accessToken` + `refreshToken` in `localStorage` (plus cookies), redirects `super_admin` → `/super-admin` and `admin`/`staff` → `/admin` | No "Forgot Password" reset flow; no social/OAuth login |
| `/admin/signup` | `pages/admin/Signup.tsx` | Public | Studio + owner account creation, auto-slug preview, password strength meter, honeypot field | Subdomain preview displays `gallery.mementa.com/s/{slug}` (custom domain not yet live) |
| `/admin` | `pages/admin/EventsList.tsx` | `ProtectedRoute` | Tenant-scoped event list, search & status filter pills, Active Spotlight card (`object-[center_25%]`), Create Event modal, Edit PIN/details modal, Lock/Unlock, Delete Event, QR Card modal (`QrCardModal.tsx`), theme toggle (Light/Dark), conditional `Super Admin` button (only for `super_admin`), clean logout clearing tokens & selection cache | Cover fallback uses `/studio-portrait.jpg` if no photos uploaded yet |
| `/admin/events/:id` | `pages/admin/EventUpload.tsx` | `ProtectedRoute` | Bulk browser-side WebP uploader (`BulkUploader.tsx` + Web Worker), ceremony folder creation/filtering, photo grid with BlurHash, multi-select + bulk delete, persistent admin selections synced to backend, full-screen preview modal (`Back`, `Close`, `Prev`/`Next`, keyboard nav, instant preload of next 3 / prev 1), **Set Cover** button (`★`), Table QR modal, client-side AI Face Indexing (`@vladmandic/face-api` + `padTo512`, error reporting, re-index prompt), 2-row responsive mobile header | `.HEIC` files hang in Chrome/Edge Windows Web Worker and are not yet auto-skipped; no drag-and-drop folder reordering |
| `/admin/events/:id/selections` | `pages/admin/EventSelections.tsx` | `ProtectedRoute` | View all client-selected photos grouped/filterable by ceremony folder, client editing notes/comments, `Unlock for Client Changes` button (for `submitted` events), `ExportToolbar.tsx` downloads | Responsive 2-row header on mobile |
| `/admin/settings` | `pages/admin/Settings.tsx` | `ProtectedRoute` | Edit studio name, accent color, upload studio logo (presigned R2 PUT), storage quota readout, `Log out all devices` (revokes studio tokens + clears local tokens) | Still uses older dark styling (`#09090b`/indigo) instead of Atelier cream palette; subdomain preview shows `https://{slug}.mementa.com` |
| `/super-admin` | `pages/super-admin/SuperAdminDashboard.tsx` | `ProtectedRoute (requireRole="super_admin")` | Owner-only console (`SUPER_ADMIN_EMAIL` allowlist), KPI cards (Studios, Users, Events, Photos, Selections, Storage Used/Limit), status breakdown, 5 tabs (Overview, Studios, Users, Events, Activity), Customize Studio modal (name, plan presets, custom event/storage limits, custom domain, brand color, Revoke Sessions, Delete Studio with slug confirmation), Unlock locked users, Edit Event modal, filterable audit logs | No billing/invoice tracking yet (Stripe/Razorpay not integrated) |
| `/g/:slug` | `pages/client/Gallery.tsx` | Gallery PIN | Public info fetch, PIN unlock returning `HttpOnly` cookie **and** `Bearer`/`?token=` fallback (`sessionStorage`), masonry grid (`MasonryGrid.tsx`) with BlurHash, ceremony folder filter, status filter (`All` / `Selected` / `Not reviewed`), real Light ↔ Dark toggle (`useTheme()`), instant client-side selection limit guard (no 11/12 flash), persistent hearting, `SelectionBar.tsx` floating dock + review drawer, `LightboxViewer.tsx` (zoom, side-by-side compare, filmstrip, comments, keyboard nav, static `text-paper` darkroom contrast), Find My Photos selfie search modal (`threshold: 0.95`), final Album Submit confirmation | View-only by design (no original photo downloads for clients; right-click/drag deterrent only) |
| `*` | Redirect | Public | Redirects unknown paths to `/` | — |

### Gallery Locking, Hearting/Proofing, Downloads & RAW Exports
- **Locking:** Events move `draft` → `ready` → `submitted` → `locked`. Clients calling `POST /api/gallery/:slug/submit` mark the event `submitted`, locking hearts/comments until the studio clicks **Unlock for Client Changes** (`PATCH /api/admin/events/:id/unlock`).
- **Hearting/Proofing:** Optimistic UI updates with an **instant client-side guard** (`meta.totalSelected >= meta.selectionLimit`) plus **atomic server-side enforcement** inside PostgreSQL (preventing race conditions). Polling ignores updates for photos with in-flight heart requests.
- **Downloads:** Clients are strictly **view-only** (no download button, `X-Content-Type-Options: nosniff`, casual right-click/drag block).
- **RAW Exports (`ExportToolbar.tsx` + `server/src/lib/exporters.ts`):** `GET /api/admin/events/:id/export?format=...` supports:
  - `txt` (`selected.txt`)
  - `csv`
  - `json` (`{event}-selected.json`)
  - `lightroom` (filter string JSON)
  - `bat` (`copy-selected-windows.bat` — reads `selected.txt` and matches `name.*`)
  - `command` (`copy-selected-mac.command` — reads `selected.txt` and matches `name.*`)

---

## 3. Design System & Dependencies (`client/`)

### Design Tokens (`client/src/index.css`)
- **Fonts:**
  - `--font-serif`: `"Fraunces", Georgia, Cambria, "Times New Roman", Times, serif`
  - `--font-sans`: `"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
  - `--font-mono`: `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Light Mode (Atelier Light):**
  - `--color-alabaster`: `#faf9f6`
  - `--color-bone`: `#f3f1ec`
  - `--color-ink`: `#18181b`
  - `--color-stone`: `#71717a`
  - `--color-hairline`: `#e4e2dc`
  - `--color-bronze`: `#9a6b4c`
  - `--color-bronze-soft`: `#b5896b`
  - `--color-sage`: `#2e6f5e`
- **Static Darkroom / Always-Light Tokens (never invert in `html.dark`):**
  - `--color-paper`: `#faf9f6`
  - `--color-darkroom`: `#111110`
  - `--color-darkroom-elevated`: `#1c1b19`
  - `--color-darkroom-hairline`: `#2c2a27`
- **Dark Mode (`html.dark`):**
  - `--color-alabaster`: `#111110`
  - `--color-bone`: `#1c1b19`
  - `--color-ink`: `#f4f2ed`
  - `--color-stone`: `#a1a1aa`
  - `--color-hairline`: `#2c2a27`
  - `--color-bronze`: `#c28e6b`
  - `--color-bronze-soft`: `#d4a688`
  - `--color-sage`: `#4fa38b`
- **Tailwind Setup:** Tailwind CSS v4 via `@tailwindcss/vite` (`@import "tailwindcss";` + `@theme {}` block in `client/src/index.css`).

### `client/package.json` Dependencies
- **Runtime:** `@sentry/react` (`^11.22.0`), `@tanstack/react-virtual` (`^3.14.28`), `@vladmandic/face-api` (`^1.7.15`), `blurhash` (`^2.0.5`), `heic-to` (`^1.6.7`), `heic2any` (`^0.0.4`), `lucide-react` (`^1.81.0`), `qrcode` (`^1.5.4`), `react` (`^19.3.1`), `react-dom` (`^19.3.1`), `react-router-dom` (`^7.18.7`)
- **Dev:** `@tailwindcss/vite` (`^4.3.5`), `@types/node`, `@types/qrcode`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react` (`^6.3.0`), `oxlint` (`^1.94.0`), `tailwindcss` (`^4.3.5`), `typescript` (`~7.0.2`), `vite` (`^8.4.0`)

---

## 4. Backend Schema, API & Security Status (`server/`)

### Drizzle PostgreSQL Schema (`server/src/db/schema.ts`)
- **Enums:** `user_role` (`admin`, `staff`, `super_admin`), `studio_plan` (`trial`, `starter`, `pro`), `event_status` (`draft`, `ready`, `submitted`, `locked`), `photo_status` (`uploading`, `ready`, `failed`)
- **Tables:**
  1. **`studios`:** `id` (uuid PK), `name`, `slug` (unique), `custom_domain` (unique), `logo_url`, `brand_color` (default `#18181b`), `plan`, `storage_used_bytes` (bigint), `storage_limit_bytes` (bigint, default 5 GB), `event_limit` (default 3), `token_version` (default 1), `last_quota_alert_pct` (default 0), `created_at`
  2. **`users`:** `id` (uuid PK), `studio_id` (FK → `studios.id` cascade), `name`, `email` (unique), `password_hash`, `role` (`user_role`), `failed_login_attempts`, `locked_until`, `totp_secret_encrypted`, `totp_enabled`, `created_at`
  3. **`admin_sessions`:** `id` (uuid PK), `user_id` (FK → `users.id` cascade), `refresh_token_hash`, `expires_at`, `revoked_at`, `created_at`
  4. **`events`:** `id` (uuid PK), `studio_id` (FK), `slug` (unique), `name`, `client_name`, `event_date`, `selection_limit` (default 450), `password_hash`, `gallery_passcode`, `cover_photo_id` (uuid nullable), `pin_version` (default 1), `watermark_enabled`, `status`, `expires_at`, `expiry_warned`, `archived_at`, `created_by` (FK → `users.id`), `created_at`, `updated_at`
  5. **`folders`:** `id` (uuid PK), `studio_id` (FK), `event_id` (FK), `name`, `sort_order`, `created_at` (unique on `event_id, name`)
  6. **`photos`:** `id` (uuid PK), `studio_id` (FK), `event_id` (FK), `folder_id` (FK nullable), `original_filename`, `thumb_key`, `preview_key`, `original_key`, `width`, `height`, `blurhash`, `file_size_bytes`, `last_modified_ms`, `face_indexed`, `status`, `created_at` (unique identity index on `event_id, folder_id, original_filename, file_size_bytes, last_modified_ms`)
  7. **`selections`:** `id` (uuid PK), `studio_id` (FK), `event_id` (FK), `photo_id` (FK), `device_id`, `created_at` (unique on `event_id, photo_id`)
  8. **`comments`:** `id` (uuid PK), `studio_id` (FK), `event_id` (FK), `photo_id` (FK), `author_name`, `text`, `created_at`
  9. **`submissions`:** `id` (uuid PK), `event_id` (FK), `total_selected`, `submitted_at`
  10. **`photo_faces`:** `id` (uuid PK), `event_id` (FK), `photo_id` (FK), `descriptor` (`pgvector(512)`), `created_at`
  11. **`audit_logs`:** `id` (uuid PK), `studio_id` (FK nullable), `event_id` (FK nullable), `actor_type`, `actor_id`, `action`, `metadata` (jsonb), `created_at`

### Express API Routes
- **Health:** `GET /health`, `GET /api/health` (public)
- **Auth (`/api/auth` & `/api/admin/auth` — `auth.ts`):**
  - `POST /signup`, `POST /register` (public, rate-limited 5/hr)
  - `POST /login` (public, rate-limited 5/15m, lockout after 5 fails, optional 2FA TOTP)
  - `POST /refresh` (cookie or `body.refreshToken`)
  - `POST /logout` (cookie or `body.refreshToken`)
  - `POST /revoke-all`, `POST /logout-all` (`requireAdmin`)
  - `POST /2fa/setup`, `POST /2fa/verify` (`requireAdmin`)
  - `GET /me` (`requireAdmin`)
- **Admin Events (`/api/admin/events` — `adminEvents.ts`, all `requireAdmin` + tenant-scoped by `studioId`):**
  - `GET /` (list events with counts + chosen/fallback `coverPhotoKey`)
  - `POST /` (create event)
  - `GET /studio`, `PATCH /studio`, `POST /studio/logo-presign`
  - `GET /:id`, `PATCH /:id`, `DELETE /:id`
  - `PATCH /:id/cover` (set `coverPhotoId`)
  - `POST /:id/folders`, `DELETE /:id/folders/:folderId`
  - `GET /:id/selections`, `POST /:id/selections`, `DELETE /:id/selections/:photoId`
  - `PATCH /:id/unlock`
  - `GET /:id/export` (`txt`, `csv`, `json`, `lightroom`, `bat`, `command`)
- **Admin Uploads & Faces (`/api/admin/events` — `adminUploads.ts`, all `requireAdmin`):**
  - `POST /:id/uploads/presign` (batches up to 50 files, quota check, filename sanitize, dedup, `image/webp` or `image/jpeg` only)
  - `POST /:id/uploads/confirm` (up to 50 files, updates storage usage + triggers quota alerts)
  - `GET /:id/photos` (supports `folderId`, `unindexedOnly`, `limit`, `offset`)
  - `DELETE /:id/photos/:photoId`, `POST /:id/photos/bulk-delete`
  - `POST /:id/faces` (batch insert 512-dim vectors into `photo_faces` and mark `faceIndexed = true`)
  - `POST /:id/index-faces` (legacy optional server proxy to `FACE_SERVICE_URL`)
- **Super Admin (`/api/super-admin` — `superAdmin.ts`, all `requireSuperAdmin` + optional `SUPER_ADMIN_EMAIL` allowlist):**
  - `GET /overview`, `GET /studios`, `PATCH /studios/:id`, `POST /studios/:id/revoke-sessions`, `DELETE /studios/:id`, `GET /users`, `PATCH /users/:id/unlock`, `GET /events`, `GET /events/:id`, `PATCH /events/:id`, `GET /audit-logs`
- **Client Gallery (`/api/gallery` — `gallery.ts`):**
  - `GET /:slug/public-info` (public)
  - `POST /:slug/verify` (public, rate-limited 10/15m per IP+slug & 100/15m per event)
  - `GET /:slug/meta`, `GET /:slug/photos` (`requireGallerySession`)
  - `POST /:slug/selections`, `DELETE /:slug/selections/:photoId` (`requireGallerySession`)
  - `GET /:slug/comments`, `POST /:slug/comments` (`requireGallerySession`)
  - `POST /:slug/submit` (`requireGallerySession`)
  - `POST /:slug/face-warmup` (public), `POST /:slug/face-search` (`requireGallerySession`, rate-limited 10/5m, accepts `descriptor` up to threshold `0.99` or `imageBase64`)
- **Media Proxy (`/media` — `media.ts`):**
  - `GET /studios/:studioId/events/:eventId/:folderType/:filename`
  - `GET /events/:eventId/:folderType/:filename`
  - Validates `gallery_session`/`admin_session` cookie, `Authorization: Bearer`, or `?token=`, streams from private R2 with `stream.on("error")` & `res.on("close")` cleanup.
- **Internal Cron (`internalCron.ts`):** `POST /daily` (protected by `CRON_SECRET`).

### Auth, Security & Rate Limiting
- **JWTs (`jose`, HS256):** Issuer `mementa-api`, audience `mementa-web`; admin access `15m`, refresh `7d`, gallery `12h`.
- **Cookies:** `HttpOnly`, `secure: isProd`, `sameSite: isProd && !COOKIE_DOMAIN ? "none" : "lax"`, optional `domain: COOKIE_DOMAIN`. Paired with `Authorization: Bearer` + `?token=` fallback for cross-origin mobile browsers (iOS Safari/Chrome ITP).
- **Middleware:** `app.set("trust proxy", 1)`, `helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })`, strict origin/referer check on mutating requests, `cors({ credentials: true })`, general API limiter `600/min`, plus strict limiters on `/signup`, `/login`, `/verify`, and `/face-search`.

### `server/package.json` Dependencies
- **Runtime:** `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@sentry/node`, `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `drizzle-orm`, `express` (`^5.3.0`), `express-rate-limit`, `helmet`, `jose`, `otplib`, `pg`, `zod` (`^4.6.7`)
- **Dev:** `@types/*`, `drizzle-kit`, `tsx`, `typescript` (`^7.0.2`)

---

## 5. Edge & AI Workers + Environment Variable Names (`worker-cdn/`, `face-indexer/`)

### `worker-cdn/src/index.ts` (Cloudflare Worker — Auth Proxy & Edge Cache)
- Accepts `GET`, `HEAD`, `OPTIONS` only; enforces CORS from `ALLOWED_ORIGIN`.
- Matches `/studios/{studioId}/events/{eventId}/{thumbs|previews}/{filename}` (and legacy `/events/...`).
- **Auth:** Reads `gallery_session` or `admin_session` **cookie only** (does not yet accept `Bearer` or `?token=` — currently bypassed in production via Render `/media` until a shared custom domain with `COOKIE_DOMAIN` is connected). Verifies HS256 JWT via Web Crypto (`iss === "mementa-api"`, `aud === "mementa-web"`, `exp`, `studioId`, and `eventId` for gallery tokens).
- **Caching:** Uses `caches.default` with normalized internal key `https://cache.internal/{objectKey}`. On cache miss, fetches from private R2 (`MEDIA_BUCKET`), tees stream to store edge copy with `Cache-Control: public, max-age=31536000, immutable`, and returns browser copy with `Cache-Control: private, max-age=3600` + `X-Content-Type-Options: nosniff`.

### `face-indexer/app.py` (Python FastAPI — Optional AuraFace-v1 Service)
- Uses `opencv/face_detection_yunet` + `fal/AuraFace-v1` (`glintr100.onnx` via `onnxruntime` CPU).
- **Endpoints:**
  - `GET /warmup` — Loads models into memory (**no auth**).
  - `POST /embed-selfie` — Accepts `{ imageBase64 }`, returns 512-dim normalized `{ descriptor }`.
  - `POST /embed-url` — Accepts `{ url }`, fetches image and returns `{ descriptors }`.
- **API-Key Auth:** Checks header `x-face-secret` against `FACE_SERVICE_SECRET` **only if `FACE_SERVICE_SECRET` is non-empty** (if unset, endpoints are open).

### Environment Variable Names Only (No Values)

- **`client/` (`import.meta.env.*`):**
  - `VITE_API_URL`, `VITE_MEDIA_URL`, `VITE_SENTRY_DSN`
  - `VITE_APP_NAME`, `VITE_APP_TAGLINE`, `VITE_ROOT_DOMAIN`, `VITE_SUPPORT_EMAIL`
  - Built-in: `DEV`, `MODE`
- **`server/` (`process.env.*`):**
  - Core: `PORT`, `NODE_ENV`, `CLIENT_ORIGIN`, `CORS_ORIGIN`, `FRONTEND_URL`, `COOKIE_DOMAIN`, `ROOT_DOMAIN`, `JWT_SECRET`, `SUPER_ADMIN_EMAIL`
  - Database: `DATABASE_URL`
  - Branding / Email / Alerts: `APP_NAME`, `FROM_EMAIL`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL`, `RESEND_API_KEY`, `STUDIO_NOTIFY_WEBHOOK_URL`
  - Cloudflare R2: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
  - Security / Cron / Bot Check: `CRON_SECRET`, `TURNSTILE_SECRET_KEY`
  - Optional Face Worker: `FACE_SERVICE_URL`, `FACE_SERVICE_SECRET`, `FACE_WORKER_API_KEY`
  - Seed Script Only: `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- **`worker-cdn/` (Cloudflare Worker `env.*`):**
  - `MEDIA_BUCKET` (R2 binding), `JWT_SECRET` (secret), `ALLOWED_ORIGIN`
- **`face-indexer/` (`os.getenv`):**
  - `FACE_SERVICE_SECRET`

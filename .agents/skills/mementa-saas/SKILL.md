---
name: mementa-saas
description: Master engineering, design, billing, performance, and DPDP security skill for the Mementa wedding photo proofing and AI face-search SaaS monorepo (client/, server/, worker-cdn/, face-indexer/). Use whenever building, refactoring, or reviewing any Mementa UI, database schema, billing/quota flow, uploader, gallery, edge worker, or security/privacy feature.
---

# Mementa Commercial SaaS Master Skill

This single consolidated skill governs all development across the **Mementa** monorepo. Read the core rules below on every task, and load the relevant reference file(s) from `references/` before writing code in that area.

## Reference Routing
- **UI, landing page, dashboard, gallery layout, typography, branding, QR cards** → Read `references/editorial-ui.md`
- **Plans, storage limits, entitlements, Razorpay subscriptions, webhooks, Resend alerts** → Read `references/billing-quotas.md`
- **Uploader, SHA-256 deduplication, justified rows/virtualized gallery, lightbox, `worker-cdn/`, ZIP downloads** → Read `references/gallery-media-perf.md`
- **Auth, cookies, tenant isolation, R2 presigning, RAW export scripts, `face-indexer/`, India DPDP compliance** → Read `references/security-dpdp.md`

## Non-Negotiable Core Rules (Always Apply)
1. **Editorial Luxury Identity (Tailwind v4 `@theme`):**
   - Fonts: `Fraunces` (serif display), `Plus Jakarta Sans` (body sans), `JetBrains Mono` (monospace) + `tabular-nums`.
   - Adaptive tokens (`html.dark` supported): `--color-alabaster` (`#faf9f6`), `--color-bone` (`#f3f1ec`), `--color-ink` (`#18181b`), `--color-stone` (`#71717a`), `--color-hairline` (`#e4e2dc`), `--color-bronze` (`#9a6b4c`), `--color-bronze-soft` (`#b5896b`), `--color-sage` (`#2e6f5e`).
   - Static tokens (never invert in `html.dark`): `--color-paper` (`#faf9f6`), `--color-darkroom` (`#111110`), `--color-darkroom-elevated` (`#1c1b19`), `--color-darkroom-hairline` (`#2c2a27`).
   - Never use neon/purple gradients or heavy drop shadows.
2. **Real Repo Conventions (Zero Duplicates):**
   - Use the existing `folders` table for ceremony groupings (do **not** create a duplicate `event_collections` table).
   - Python AI face-embedding service directory is `face-indexer/` (not `face-worker/`).
3. **Env-Driven Branding:** Never hardcode `"Vikash Studios"` or brand URLs in components—always pull from `client/src/config/brand.ts` and `server/src/config/brand.ts`.
4. **Tenant Isolation & Security:** Scope every studio DB query by `studio_id = req.studioId`, verify R2 sizes server-side via `HeadObject`, allowlist filenames and neutralize CSV formula prefixes before generating `.bat`/`.command`/`.csv` RAW exports, and never rate-limit `GET /health` or `GET /api/health`.
5. **RAM-Only Face AI (India DPDP Ready):** Process guest selfies strictly in memory (browser `@vladmandic/face-api` or `face-indexer/` protected by `x-face-secret`), never persist selfies to R2/DB/disk/logs, and always show an unbundled consent notice.
6. **Non-Breaking Quotas & Edge Media:** Never route image binaries or ZIPs through Render's 512 MB server; use direct R2 presigns, `worker-cdn/`, and client-side `fflate` ZIPs. Hitting 100% storage blocks only new uploads—never break live `/g/:slug` galleries.

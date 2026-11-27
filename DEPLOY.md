# Deployment Guide — Photo Studio Gallery App

## 1. Cloudflare R2 Bucket & Lifecycle
1. Create a **private** R2 bucket named `studio-gallery-media`.
2. Set **R2 CORS Policy** to allow `PUT` and `GET` from `https://gallery.studiodomain.com` (and `http://localhost:5173` for dev), exposing the `ETag` header.
3. Add an **R2 Lifecycle Rule** on prefix `events/` to auto-expire objects after **60 or 90 days**, matching your event `expiresAt` policy.

## 2. Cloudflare Worker CDN (`worker-cdn/`)
1. `cd worker-cdn && npm install`
2. Set the shared JWT secret:
   `npx wrangler secret put JWT_SECRET`
3. Deploy:
   `npx wrangler deploy`
4. Map custom domain route `https://media.studiodomain.com/*` in the Cloudflare Dashboard.

## 3. Node.js API (`server/`)
Deploy to an **always-on** Node host (e.g., Fly.io, Koyeb, or small VPS) mapped to `https://api.studiodomain.com`:
- Uses standard `pg` driver (`node-postgres` with connection pooling and interactive transaction support on Neon or any standard PostgreSQL).
- `NODE_ENV=production`
- `PORT=4000`
- `CLIENT_ORIGIN=https://gallery.studiodomain.com`
- `COOKIE_DOMAIN=.studiodomain.com`
- `DATABASE_URL=<Neon PostgreSQL URL>`
- `JWT_SECRET=<same 64-char secret as Worker>`
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME=studio-gallery-media`
- Optional: `STUDIO_NOTIFY_WEBHOOK_URL` (receives POST JSON when a client submits final selections)
- Run `npm run db:push && npm run db:seed` once against production DB.

### Database Backup & Reliability Note
- **Free Tier vs Production:** Neon's free tier has point-in-time recovery (PITR) limited to ~24 hours.
- **Production Recommendation:** Before paying clients rely on the app, upgrade to Neon Launch/Scale ($19/mo with 7–30 days of PITR backup retention) or a managed provider like Supabase Pro (~₹2,250/mo) to ensure client selection records and comments are protected against accidental drops or data loss.

## 4. React Frontend (`client/`)
Connect `client/` to **Cloudflare Pages** mapped to `https://gallery.studiodomain.com`:
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables:
  - `VITE_API_URL=https://api.studiodomain.com/api`
  - `VITE_MEDIA_URL=https://media.studiodomain.com`

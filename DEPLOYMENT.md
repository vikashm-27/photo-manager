# Mementa — Production Deployment & Security Checklist

## 1. Environment Variables
### Backend (`server/.env`)
- `PORT=5000` (or platform-assigned)
- `NODE_ENV=production`
- `CLIENT_ORIGIN="https://gallery.mementa.com"` *(comma-separated allowlist if multiple origins)*
- `COOKIE_DOMAIN=".mementa.com"`
- `DATABASE_URL` — Neon PostgreSQL pooled connection string (`?sslmode=require`)
- `JWT_SECRET` — 64+ character random hex secret (shared with `worker-cdn`)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
- `FACE_SERVICE_URL` — Optional Python face-embedding worker URL
- `FACE_WORKER_API_KEY` — Shared secret sent in `X-Worker-Api-Key` header to `face-worker`

### Frontend (`client/.env`)
- `VITE_API_URL="https://api.mementa.com/api"`
- `VITE_MEDIA_URL="https://media.mementa.com"`

---

## 2. Database Migration
Run once before starting production traffic:
```bash
cd server
npm run db:push
```

---

## 3. Cloudflare R2 Bucket CORS Policy (Strict Origin)
In **Cloudflare Dashboard → R2 → Bucket → Settings → CORS Policy**, restrict `PUT` uploads strictly to your studio frontend origin(s):
```json
[
  {
    "AllowedOrigins": [
      "https://gallery.mementa.com"
    ],
    "AllowedMethods": [
      "GET",
      "PUT",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Content-Type",
      "Cache-Control"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```
Disable public `r2.dev` access before launch so all media flows exclusively through `worker-cdn`.

---

## 4. Cloudflare Worker (`worker-cdn/`)
Deploy `worker-cdn` with:
- Binding `MEDIA_BUCKET` → your R2 bucket
- Secret `JWT_SECRET` (matching `server/.env`)
- Var `ALLOWED_ORIGIN="https://gallery.mementa.com"`

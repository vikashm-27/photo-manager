# Mementa Gallery & Media Performance Reference

Indian weddings routinely upload 2,000 to 6,000 photos per event and guests browse on variable 4G/5G mobile networks. Follow these rules in `client/`, `server/`, and `worker-cdn/`.

## 1. Zero-CLS Virtualized Masonry (`client/`)
- **Always Virtualize Large Grids:** Use `@tanstack/react-virtual` (or windowed masonry columns) for event galleries so the browser only mounts visible rows + overscan, even with 5,000+ photos.
- **Store Dimensions at Upload:** Capture `width` and `height` during client upload and persist them on the `photos` table in Neon. Reserve exact card aspect ratios (`aspect-ratio: width / height`) before images load so masonry grids never jump (Zero CLS).
- **Progressive Loading:** Render a warm alabaster/stone placeholder (`#F0EEE9`), load images with `loading="lazy"` and `decoding="async"`, and fade in over `200ms` on `onLoad`.

## 2. Smart Resumable Uploader (`client/` & `server/`)
- **Off-Main-Thread Processing:** Compute SHA-256 `file_hash` and generate WebP display thumbnails/previews inside a Web Worker (or async non-blocking queue) so the studio UI stays responsive while uploading folders.
- **Deduplication on Retry:** Send `file_hash` + `collection_id` in the presign batch request. If the same `file_hash` already exists for that event, skip re-uploading to R2 and mark the file as `"Already uploaded"` so flaky hotel Wi-Fi retries resume cleanly.
- **Concurrency Cap:** Limit simultaneous R2 `PUT` uploads to `3–5` concurrent connections with exponential backoff retries (`3` attempts per file).
- **Image Variants:** Serve compact WebP thumbnails (`~600px` wide) in the masonry grid, balanced WebP previews (`~1600–2000px` wide) in the lightbox, and original/full-res files only on explicit download when `allow_guest_downloads` is enabled.

## 3. Edge Delivery & Caching (`worker-cdn/`)
- **Private Bucket Only:** Never enable public `r2.dev` URLs. All media reads flow through `worker-cdn/` after validating the signed token or gallery session JWT.
- **Immutable Cache Headers:** Because R2 object keys are content-addressed or UUID-prefixed, return `Cache-Control: private, max-age=31536000, immutable` (or short-lived edge caching keyed carefully after auth verification) and handle `If-None-Match` / `ETag` cleanly.
- **Avoid Proxying Media Through Render:** Presigned uploads go directly from browser to Cloudflare R2; media reads go directly from browser to `worker-cdn/`. Render (`server/`) handles only lightweight JSON metadata and auth.

## 4. Optimistic Proofing & Fast Downloads
- **Instant Hearting:** Use `@tanstack/react-query` `onMutate` optimistic updates when a couple hearts a photo or adds a retouching note, rolling back gracefully with a `sonner` toast only if the API call fails.
- **Client-Side ZIP Bundling:** For guest `"Download All My Photos"` (selfie results), stream fetched blobs into `fflate` in the browser (with a clean progress indicator) rather than consuming Render's 512 MB RAM to zip files on the backend.

## 5. Do Not
- Do NOT render thousands of full-resolution `<img>` tags in an unvirtualized DOM container.
- Do NOT route image binary uploads or ZIP generation through the 512 MB Render Node.js server.
- Do NOT run synchronous file hashing or canvas resizing across hundreds of files on the main UI thread.

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { Camera, Eye, EyeOff, Lock, Moon, Sparkles, Sun, X, Zap } from "lucide-react";
import {
  apiFetch,
  ApiError,
  buildMediaUrl,
  setGalleryToken,
  type GalleryMeta,
  type GalleryPhoto,
} from "../../lib/api";
import MasonryGrid from "../../components/gallery/MasonryGrid";
import SelectionBar from "../../components/gallery/SelectionBar";
import LightboxViewer from "../../components/gallery/LightboxViewer";
import { extractSelfieDescriptor } from "../../lib/faceAi";
import { useTheme } from "../../lib/theme";

type FilterMode = "all" | "selected" | "unreviewed";

export default function Gallery() {
  const { slug } = useParams<{ slug: string }>();

  const [meta, setMeta] = useState<GalleryMeta | null>(null);
  const [publicInfo, setPublicInfo] = useState<{
    name: string;
    clientName: string;
    eventDate: string | null;
  } | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [expired, setExpired] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const darkCanvas = theme === "dark";
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [faceSearching, setFaceSearching] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [faceMatchIds, setFaceMatchIds] = useState<Set<string> | null>(null);

  // Track in-flight heart requests so 10s polling never causes flicker
  const pendingHeartIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadMeta = useCallback(async () => {
    if (!slug) return;
    try {
      const res = await apiFetch<{ event: GalleryMeta }>(`/gallery/${slug}/meta`);
      setMeta(res.event);
      setNeedsPassword(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setNeedsPassword(true);
        try {
          const info = await apiFetch<{
            name: string;
            clientName: string;
            eventDate: string | null;
          }>(`/gallery/${slug}/public-info`);
          setPublicInfo(info);
        } catch (infoErr) {
          if (infoErr instanceof ApiError && infoErr.status === 410) setExpired(true);
          else setNotFound(true);
        }
      } else if (err instanceof ApiError && err.status === 410) {
        setExpired(true);
      } else if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      }
    }
  }, [slug]);

  const loadPhotos = useCallback(
    async (cursor: string | null, reset: boolean) => {
      if (!slug) return;
      setLoadingPhotos(true);
      try {
        const params = new URLSearchParams({ filter, limit: "100" });
        if (activeFolderId) params.set("folderId", activeFolderId);
        if (cursor) params.set("cursor", cursor);

        const res = await apiFetch<{
          photos: GalleryPhoto[];
          nextCursor: string | null;
        }>(`/gallery/${slug}/photos?${params.toString()}`);

        setPhotos((prev) => (reset ? res.photos : [...prev, ...res.photos]));
        setNextCursor(res.nextCursor);
      } finally {
        setLoadingPhotos(false);
      }
    },
    [slug, activeFolderId, filter]
  );

  useEffect(() => {
    void loadMeta();
    if (slug) {
      apiFetch(`/gallery/${slug}/face-warmup`, { method: "POST" }).catch(() => {});
    }
  }, [loadMeta, slug]);

  useEffect(() => {
    if (meta) {
      void loadPhotos(null, true);
    }
  }, [meta?.id, activeFolderId, filter, loadPhotos]);

  // 10-second active-tab family sync polling
  useEffect(() => {
    if (!meta || !slug) return;
    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const sync = await apiFetch<{
          selectedPhotoIds: string[];
          totalSelected: number;
          status: GalleryMeta["status"];
        }>(`/gallery/${slug}/selections/sync`);

        const selectedSet = new Set(sync.selectedPhotoIds);
        setMeta((prev) =>
          prev
            ? {
                ...prev,
                totalSelected: sync.totalSelected,
                status: sync.status,
              }
            : prev
        );
        setPhotos((prev) =>
          prev.map((p) =>
            pendingHeartIdsRef.current.has(p.id)
              ? p
              : { ...p, isSelected: selectedSet.has(p.id) }
          )
        );
      } catch {
        // Ignore transient polling errors
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [meta?.id, slug]);

  async function verifyWithPassword(targetPassword: string) {
    if (!slug) return;
    setAuthError(null);
    setVerifying(true);
    try {
      const verifyRes = await apiFetch<{ ok: boolean; eventId: string; token?: string }>(
        `/gallery/${slug}/verify`,
        {
          method: "POST",
          body: JSON.stringify({ password: targetPassword }),
        }
      );
      if (verifyRes.token) {
        setGalleryToken(slug, verifyRes.token);
      }
      await loadMeta();
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    await verifyWithPassword(password);
  }

  async function handleQuickAccess() {
    const devPassword = "harsi2026";
    setPassword(devPassword);
    await verifyWithPassword(devPassword);
  }

  async function handleToggleHeart(photo: GalleryPhoto) {
    if (!slug || !meta) return;
    if (meta.status === "submitted" || meta.status === "locked") return;

    const nextSelected = !photo.isSelected;

    // Instant client-side limit guard before optimistic update (prevents 11/12 flash)
    if (nextSelected && meta.totalSelected >= meta.selectionLimit) {
      showToast(
        meta.selectionLimit === 0
          ? "Selections are disabled for this gallery (limit is 0)."
          : `Selection limit reached (${meta.selectionLimit}/${meta.selectionLimit}). Deselect a photo to pick another.`
      );
      return;
    }

    pendingHeartIdsRef.current.add(photo.id);

    // Optimistic update
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, isSelected: nextSelected } : p))
    );
    setMeta((prev) =>
      prev
        ? {
            ...prev,
            totalSelected: Math.max(
              0,
              prev.totalSelected + (nextSelected ? 1 : -1)
            ),
          }
        : prev
    );

    try {
      if (nextSelected) {
        const res = await apiFetch<{ totalSelected: number }>(
          `/gallery/${slug}/selections`,
          {
            method: "POST",
            body: JSON.stringify({ photoId: photo.id }),
          }
        );
        setMeta((prev) =>
          prev ? { ...prev, totalSelected: res.totalSelected } : prev
        );
      } else {
        const res = await apiFetch<{ totalSelected: number }>(
          `/gallery/${slug}/selections/${photo.id}`,
          { method: "DELETE" }
        );
        setMeta((prev) =>
          prev ? { ...prev, totalSelected: res.totalSelected } : prev
        );
      }
    } catch (err) {
      // Revert optimistic UI on error (e.g. 409 limit reached)
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, isSelected: !nextSelected } : p))
      );
      setMeta((prev) =>
        prev
          ? {
              ...prev,
              totalSelected: Math.max(
                0,
                prev.totalSelected + (nextSelected ? -1 : 1)
              ),
            }
          : prev
      );
      showToast(
        err instanceof ApiError ? err.message : "Could not update selection"
      );
    } finally {
      pendingHeartIdsRef.current.delete(photo.id);
    }
  }

  async function handleSubmitFinal() {
    if (!slug) return;
    setSubmitting(true);
    try {
      await apiFetch(`/gallery/${slug}/submit`, { method: "POST" });
      setMeta((prev) => (prev ? { ...prev, status: "submitted" } : prev));
      showToast("Final selection submitted! The studio has been notified.");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (expired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4 text-center">
        <div className="max-w-sm space-y-2">
          <Lock className="w-7 h-7 text-stone-400 mx-auto" />
          <h1 className="font-serif text-xl text-stone-900">Gallery Expired</h1>
          <p className="text-sm text-stone-500">
            This gallery is no longer active. Please contact the studio if you need
            access restored.
          </p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4 text-center">
        <div className="max-w-sm space-y-2">
          <h1 className="font-serif text-xl text-stone-900">Gallery Not Found</h1>
          <p className="text-sm text-stone-500">
            Please check the private link shared by your photography studio.
          </p>
        </div>
      </div>
    );
  }

  if (needsPassword) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] px-4">
        <div className="w-full max-w-sm text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-stone-200 bg-white mb-5 shadow-2xs">
            <Camera className="w-5 h-5 text-zinc-800" strokeWidth={1.4} />
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-400 font-medium">
            Private Client Gallery
          </p>
          <h1 className="font-serif text-3xl text-zinc-900 mt-1.5 tracking-tight">
            {publicInfo?.name || "Private Gallery"}
          </h1>
          {publicInfo?.clientName && (
            <p className="text-sm text-zinc-500 mt-1.5">
              {publicInfo.clientName}
              {publicInfo.eventDate ? ` · ${publicInfo.eventDate}` : ""}
            </p>
          )}

          <form
            onSubmit={handleVerify}
            className="mt-8 bg-white border border-stone-200/90 rounded-xl p-6 space-y-4 text-left shadow-sm"
          >
            {authError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {authError}
              </div>
            )}
            <div>
              <label
                htmlFor="gallery-password"
                className="block text-[11px] uppercase tracking-[0.14em] text-zinc-500 font-medium mb-1.5"
              >
                Gallery Password
              </label>
              <div className="relative">
                <input
                  id="gallery-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-stone-200 rounded-lg bg-[#FAF9F6]/50 text-zinc-900 focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={verifying}
              className="w-full py-2.5 bg-zinc-900 text-white text-xs font-medium tracking-wider uppercase rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? "Opening..." : "Open Gallery"}
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleQuickAccess()}
                className="w-full py-2.5 border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold tracking-wide rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Quick Access (Dev: harsi2026)</span>
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  if (!meta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-sm text-zinc-400">
        Opening gallery...
      </div>
    );
  }

  const isLocked = meta.status === "submitted" || meta.status === "locked";
  const displayedPhotos = faceMatchIds
    ? photos.filter((p) => faceMatchIds.has(p.id))
    : photos;

  async function handleSelfieUpload(file: File) {
    if (!slug) return;
    setFaceError(null);
    setFaceSearching(true);
    try {
      const descriptor = await extractSelfieDescriptor(file);
      if (!descriptor) {
        setFaceError("No clear face detected in this selfie. Please try a well-lit front-facing photo.");
        return;
      }
      const res = await apiFetch<{ photoIds: string[]; indexedTotal: number }>(
        `/gallery/${slug}/face-search`,
        {
          method: "POST",
          body: JSON.stringify({ descriptor, threshold: 0.95 }),
        }
      );
      if (res.indexedTotal === 0) {
        setFaceError("Face search has not been indexed by the studio yet for this gallery.");
        return;
      }
      setFaceMatchIds(new Set(res.photoIds));
      setShowFaceModal(false);
      showToast(
        res.photoIds.length > 0
          ? `Found ${res.photoIds.length} photos matching your face`
          : "No matching photos found in this gallery"
      );
    } catch (err) {
      setFaceError(err instanceof Error ? err.message : "Face search failed");
    } finally {
      setFaceSearching(false);
    }
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        darkCanvas ? "bg-darkroom text-paper" : "bg-alabaster text-ink"
      }`}
    >
      {/* Editorial Magazine Cover Hero */}
      <section
        className={`relative border-b overflow-hidden transition-colors duration-200 flex items-end ${
          meta.coverPhotoKey ? "min-h-[55vh] sm:min-h-[68vh]" : "py-14 sm:py-20"
        } ${
          darkCanvas
            ? "bg-darkroom-elevated border-darkroom-hairline"
            : "bg-bone/50 border-hairline"
        }`}
      >
        {meta.coverPhotoKey && (
          <>
            <img
              src={buildMediaUrl(meta.coverPhotoKey, meta.slug)}
              alt={meta.name}
              className="absolute inset-0 w-full h-full object-cover object-[center_25%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-darkroom/80 via-darkroom/30 to-darkroom/15" />
          </>
        )}
        <div
          className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14 text-center ${
            meta.coverPhotoKey
              ? "text-paper"
              : darkCanvas
                ? "text-paper"
                : "text-ink"
          }`}
        >
          <p className="text-[10px] uppercase tracking-[0.26em] text-bronze-soft font-medium mb-2.5">
            {meta.studioName || "Mementa"} &middot; Private Proofing
          </p>
          <p
            className={`text-[11px] uppercase tracking-[0.2em] font-medium ${
              meta.coverPhotoKey
                ? "text-paper/80"
                : darkCanvas
                  ? "text-paper/65"
                  : "text-stone"
            }`}
          >
            {meta.clientName}
            {meta.eventDate ? ` · ${meta.eventDate}` : ""}
          </p>
          <h1 className="font-serif text-4xl sm:text-6xl tracking-tight mt-2 leading-[1.06]">
            {meta.name}
          </h1>
          <p
            className={`text-xs mt-3 tabular-nums ${
              meta.coverPhotoKey
                ? "text-paper/80"
                : darkCanvas
                  ? "text-paper/65"
                  : "text-stone"
            }`}
          >
            {meta.totalPhotos} photographs &middot; Select up to {meta.selectionLimit}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById("gallery-toolbar")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className={`px-5 py-2.5 rounded-full text-xs font-medium tracking-wide transition-colors cursor-pointer ${
                meta.coverPhotoKey || darkCanvas
                  ? "bg-paper text-darkroom hover:bg-paper/90"
                  : "bg-ink text-alabaster hover:bg-ink/90"
              }`}
            >
              Explore Gallery
            </button>
            <button
              type="button"
              onClick={() => {
                setFaceError(null);
                setShowFaceModal(true);
              }}
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                meta.coverPhotoKey
                  ? "border-white/35 bg-darkroom/40 backdrop-blur-sm text-paper hover:bg-darkroom/60"
                  : darkCanvas
                    ? "border-darkroom-hairline bg-darkroom text-paper hover:border-white/30"
                    : "border-hairline bg-alabaster text-ink hover:border-ink/40"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-bronze-soft" />
              <span>Find My Photos</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sticky Proofing & Folder Bar */}
      <header
        id="gallery-toolbar"
        className={`sticky top-0 z-20 backdrop-blur-md border-b transition-colors duration-200 ${
          darkCanvas
            ? "bg-darkroom/92 border-darkroom-hairline"
            : "bg-alabaster/92 border-hairline"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                activeFolderId === null
                  ? darkCanvas
                    ? "bg-paper text-darkroom"
                    : "bg-ink text-alabaster"
                  : darkCanvas
                    ? "bg-darkroom-elevated text-paper/70 border border-darkroom-hairline hover:text-paper"
                    : "bg-alabaster text-stone border border-hairline hover:border-ink/40 hover:text-ink"
              }`}
            >
              All
            </button>
            {meta.folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFolderId(f.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  activeFolderId === f.id
                    ? darkCanvas
                      ? "bg-paper text-darkroom"
                      : "bg-ink text-alabaster"
                    : darkCanvas
                      ? "bg-darkroom-elevated text-paper/70 border border-darkroom-hairline hover:text-paper"
                      : "bg-alabaster text-stone border border-hairline hover:border-ink/40 hover:text-ink"
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 ml-auto flex-wrap">
            {faceMatchIds ? (
              <button
                type="button"
                onClick={() => setFaceMatchIds(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium bg-bronze text-paper hover:bg-bronze/90 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Matches ({faceMatchIds.size})</span>
                <X className="w-3 h-3 ml-0.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFaceError(null);
                  setShowFaceModal(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer ${
                  darkCanvas
                    ? "bg-darkroom-elevated border-darkroom-hairline text-bronze-soft hover:border-bronze"
                    : "bg-bone/60 border-hairline text-bronze hover:border-bronze"
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Find My Photos</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              title={darkCanvas ? "Switch to Atelier Light" : "Switch to Darkroom Mode"}
              className={`p-1.5 rounded-sm border transition-colors cursor-pointer ${
                darkCanvas
                  ? "bg-darkroom-elevated border-darkroom-hairline text-paper hover:border-white/30"
                  : "bg-bone/60 border-hairline text-stone hover:text-ink"
              }`}
            >
              {darkCanvas ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <div
              className={`inline-flex items-center border rounded-sm p-0.5 ${
                darkCanvas
                  ? "bg-darkroom-elevated border-darkroom-hairline"
                  : "bg-bone/60 border-hairline"
              }`}
            >
              {(["all", "selected", "unreviewed"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilter(mode)}
                  className={`px-3 py-1 text-[11px] font-medium rounded-sm capitalize transition-colors duration-150 cursor-pointer ${
                    filter === mode
                      ? darkCanvas
                        ? "bg-paper text-darkroom"
                        : "bg-ink text-alabaster"
                      : darkCanvas
                        ? "text-paper/65 hover:text-paper"
                        : "text-stone hover:text-ink"
                  }`}
                >
                  {mode === "unreviewed" ? "Not reviewed" : mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-6 pb-8">
        {displayedPhotos.length === 0 && !loadingPhotos ? (
          <div
            className={`border rounded-sm py-24 text-center text-sm mb-24 ${
              darkCanvas
                ? "bg-darkroom-elevated border-darkroom-hairline text-paper/60"
                : "bg-bone/40 border-hairline text-stone"
            }`}
          >
            No photos match this filter.
          </div>
        ) : (
          <MasonryGrid
            slug={meta.slug}
            photos={displayedPhotos}
            locked={isLocked}
            hasMore={!faceMatchIds && Boolean(nextCursor)}
            loadingMore={loadingPhotos}
            onLoadMore={() => {
              if (nextCursor && !loadingPhotos) {
                void loadPhotos(nextCursor, false);
              }
            }}
            onToggleHeart={handleToggleHeart}
            onOpenLightbox={(idx) => setLightboxIndex(idx)}
          />
        )}
      </main>

      {/* Minimal Editorial Footer */}
      <footer
        className={`border-t pb-28 pt-10 text-center text-xs transition-colors ${
          darkCanvas
            ? "border-darkroom-hairline text-paper/55"
            : "border-hairline text-stone"
        }`}
      >
        <p className="font-serif text-sm mb-1">
          Photographed by {meta.studioName || "your studio"}
        </p>
        <p className="text-[11px] opacity-80">Curated with Mementa</p>
      </footer>

      {lightboxIndex !== null && (
        <LightboxViewer
          slug={meta.slug}
          photos={displayedPhotos}
          currentIndex={lightboxIndex}
          locked={isLocked}
          onClose={() => setLightboxIndex(null)}
          onNavigate={(idx) => setLightboxIndex(idx)}
          onToggleHeart={handleToggleHeart}
          onCommentAdded={(photoId) =>
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === photoId ? { ...p, commentCount: p.commentCount + 1 } : p
              )
            )
          }
        />
      )}

      {showFaceModal && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-alabaster border border-hairline rounded-sm w-full max-w-sm p-6 text-ink shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-bronze" />
                <h2 className="font-serif text-lg text-ink">Find My Photos</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFaceModal(false)}
                className="p-1 rounded-sm text-stone hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone leading-relaxed">
              Consent notice (DPDP Act): Your selfie is processed strictly in memory (RAM) to match photos in this event and is never saved or stored.
            </p>
            {faceError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-sm px-3 py-2">
                {faceError}
              </div>
            )}
            <label className="block w-full py-3 px-4 rounded-sm bg-ink text-alabaster text-xs font-medium text-center hover:bg-ink/90 transition-colors cursor-pointer">
              {faceSearching ? "Scanning your selfie..." : "Take or Upload a Selfie"}
              <input
                type="file"
                accept="image/*"
                capture="user"
                disabled={faceSearching}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleSelfieUpload(file);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-ink text-alabaster text-xs px-4 py-2.5 rounded-sm shadow-lg border border-white/10">
          {toast}
        </div>
      )}

      <SelectionBar
        slug={slug}
        totalSelected={meta.totalSelected}
        selectionLimit={meta.selectionLimit}
        status={meta.status}
        submitting={submitting}
        selectedPhotos={photos.filter((p) => p.isSelected)}
        onToggleHeart={handleToggleHeart}
        onJumpToPhoto={(photoId) => {
          const idx = displayedPhotos.findIndex((p) => p.id === photoId);
          if (idx !== -1) setLightboxIndex(idx);
        }}
        onSubmitFinal={handleSubmitFinal}
      />
    </div>
  );
}

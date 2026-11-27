import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { Camera, Eye, EyeOff, Lock } from "lucide-react";
import {
  apiFetch,
  ApiError,
  type GalleryMeta,
  type GalleryPhoto,
} from "../../lib/api";
import MasonryGrid from "../../components/gallery/MasonryGrid";
import SelectionBar from "../../components/gallery/SelectionBar";
import LightboxViewer from "../../components/gallery/LightboxViewer";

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
  }, [loadMeta]);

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

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!slug) return;
    setAuthError(null);
    setVerifying(true);
    try {
      await apiFetch(`/gallery/${slug}/verify`, {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      await loadMeta();
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  }

  async function handleToggleHeart(photo: GalleryPhoto) {
    if (!slug || !meta) return;
    if (meta.status === "submitted" || meta.status === "locked") return;

    const nextSelected = !photo.isSelected;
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

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      {/* Editorial Hero Header */}
      <div className="bg-white border-b border-stone-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-400 font-medium">
            {meta.clientName}
            {meta.eventDate ? ` · ${meta.eventDate}` : ""}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-zinc-900 tracking-tight mt-2">
            {meta.name}
          </h1>
          <p className="text-xs text-zinc-500 mt-2 tabular-nums">
            {meta.totalPhotos} photographs · Select up to {meta.selectionLimit}
          </p>
        </div>
      </div>

      {/* Sticky Proofing & Folder Bar */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                activeFolderId === null
                  ? "bg-zinc-900 text-white"
                  : "bg-white text-zinc-600 border border-stone-200/80 hover:border-stone-300 hover:text-zinc-900"
              }`}
            >
              All
            </button>
            {meta.folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFolderId(f.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  activeFolderId === f.id
                    ? "bg-zinc-900 text-white"
                    : "bg-white text-zinc-600 border border-stone-200/80 hover:border-stone-300 hover:text-zinc-900"
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <div className="inline-flex items-center bg-white border border-stone-200/80 rounded-full p-0.5">
              {(["all", "selected", "unreviewed"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilter(mode)}
                  className={`px-3 py-1 text-[11px] font-medium rounded-full capitalize transition-colors duration-150 cursor-pointer ${
                    filter === mode
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {mode === "unreviewed" ? "Not reviewed" : mode}
                </button>
              ))}
            </div>

            <SelectionBar
              totalSelected={meta.totalSelected}
              selectionLimit={meta.selectionLimit}
              status={meta.status}
              submitting={submitting}
              onSubmitFinal={handleSubmitFinal}
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7">
        {photos.length === 0 && !loadingPhotos ? (
          <div className="bg-white border border-stone-200/80 rounded-xl py-24 text-center text-sm text-zinc-400">
            No photos match this filter.
          </div>
        ) : (
          <MasonryGrid
            slug={meta.slug}
            photos={photos}
            locked={isLocked}
            hasMore={Boolean(nextCursor)}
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

      {lightboxIndex !== null && (
        <LightboxViewer
          slug={meta.slug}
          photos={photos}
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

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white text-xs px-4 py-2.5 rounded-full shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

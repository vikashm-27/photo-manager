import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { decode } from "blurhash";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  QrCode,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import QrCardModal from "../../components/admin/QrCardModal";
import { extractFaceDescriptorsFromUrl } from "../../lib/faceAi";
import {
  apiFetch,
  ApiError,
  buildMediaUrl,
  MEDIA_BASE,
  type EventItem,
  type PhotoItem,
} from "../../lib/api";
import BulkUploader from "../../components/admin/BulkUploader";
import ErrorBoundary from "../../components/ErrorBoundary";

function BlurHashCanvas({
  hash,
  width,
  height,
}: {
  hash: string;
  width: number;
  height: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hash) return;
    try {
      const pixels = decode(hash, 32, 32);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const imgData = ctx.createImageData(32, 32);
      imgData.data.set(pixels);
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // Ignore invalid blurhash
    }
  }, [hash]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={32}
      style={{ aspectRatio: `${width} / ${height}` }}
      className="w-full h-full object-cover"
    />
  );
}

export default function EventUpload() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [addingFolder, setAddingFolder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showQrModal, setShowQrModal] = useState(false);
  const storageKey = id ? `event_selections_${id}` : "";
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(() => {
    if (!id) return new Set();
    try {
      const cached = localStorage.getItem(`event_selections_${id}`);
      if (cached) return new Set(JSON.parse(cached) as string[]);
    } catch {
      // Ignore storage errors
    }
    return new Set();
  });

  function persistSelectionCache(next: Set<string>) {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage errors
    }
  }
  const [previewPhoto, setPreviewPhoto] = useState<PhotoItem | null>(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [faceIndexing, setFaceIndexing] = useState<{
    running: boolean;
    paused: boolean;
    done: number;
    total: number;
    facesFound: number;
  } | null>(null);
  const facePausedRef = useRef(false);
  const faceCancelledRef = useRef(false);

  function toggleSelectPhoto(photoId: string) {
    const willSelect = !selectedPhotoIds.has(photoId);
    setSelectedPhotoIds((prev) => {
      const next = new Set(prev);
      if (willSelect) next.add(photoId);
      else next.delete(photoId);
      persistSelectionCache(next);
      return next;
    });

    if (!id) return;
    if (willSelect) {
      apiFetch<{ totalSelected: number }>(`/admin/events/${id}/selections`, {
        method: "POST",
        body: JSON.stringify({ photoIds: [photoId] }),
      })
        .then((res) => {
          setEvent((prev) => (prev ? { ...prev, selectionCount: res.totalSelected } : prev));
        })
        .catch(() => undefined);
    } else {
      apiFetch<{ totalSelected: number }>(`/admin/events/${id}/selections/${photoId}`, {
        method: "DELETE",
      })
        .then((res) => {
          setEvent((prev) => (prev ? { ...prev, selectionCount: res.totalSelected } : prev));
        })
        .catch(() => undefined);
    }
  }

  function handleSelectAll() {
    if (selectedPhotoIds.size === photos.length) {
      const prevIds = Array.from(selectedPhotoIds);
      const empty = new Set<string>();
      setSelectedPhotoIds(empty);
      persistSelectionCache(empty);
      if (id) {
        Promise.allSettled(
          prevIds.map((pid) =>
            apiFetch(`/admin/events/${id}/selections/${pid}`, { method: "DELETE" })
          )
        ).then(() => {
          setEvent((prev) => (prev ? { ...prev, selectionCount: 0 } : prev));
        });
      }
    } else {
      const allIds = photos.map((p) => p.id);
      const next = new Set(allIds);
      setSelectedPhotoIds(next);
      persistSelectionCache(next);
      if (id && allIds.length > 0) {
        apiFetch<{ totalSelected: number }>(`/admin/events/${id}/selections`, {
          method: "POST",
          body: JSON.stringify({ photoIds: allIds }),
        })
          .then((res) => {
            setEvent((prev) => (prev ? { ...prev, selectionCount: res.totalSelected } : prev));
          })
          .catch(() => undefined);
      }
    }
  }

  async function handleBulkDelete() {
    if (!id || selectedPhotoIds.size === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    try {
      const ids = Array.from(selectedPhotoIds);
      await apiFetch(`/admin/events/${id}/photos/bulk-delete`, {
        method: "POST",
        body: JSON.stringify({ photoIds: ids }),
      });
      setPhotos((prev) => prev.filter((p) => !selectedPhotoIds.has(p.id)));
      setSelectedPhotoIds(new Set());
      void loadEvent();
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleIndexFaces() {
    if (!id || !MEDIA_BASE || faceIndexing?.running) return;
    facePausedRef.current = false;
    faceCancelledRef.current = false;

    let targets: PhotoItem[] = [];
    for (let offset = 0; ; offset += 200) {
      const res = await apiFetch<{ photos: PhotoItem[] }>(
        `/admin/events/${id}/photos?unindexedOnly=true&limit=200&offset=${offset}`
      );
      targets.push(...res.photos);
      if (res.photos.length < 200) break;
    }

    if (targets.length === 0) {
      const reindex = window.confirm(
        "All photos are already marked indexed. Re-scan all photos in this event for faces?"
      );
      if (!reindex) return;
      for (let offset = 0; ; offset += 200) {
        const res = await apiFetch<{ photos: PhotoItem[] }>(
          `/admin/events/${id}/photos?limit=200&offset=${offset}`
        );
        targets.push(...res.photos);
        if (res.photos.length < 200) break;
      }
      if (targets.length === 0) return;
    }

    setFaceIndexing({
      running: true,
      paused: false,
      done: 0,
      total: targets.length,
      facesFound: 0,
    });

    let done = 0;
    let totalFaces = 0;
    let failedCount = 0;
    let saveError: string | null = null;
    const CHUNK_SIZE = 25;

    for (let start = 0; start < targets.length; start += CHUNK_SIZE) {
      if (faceCancelledRef.current) break;

      const chunk = targets.slice(start, start + CHUNK_SIZE);
      const entries: Array<{ photoId: string; descriptors: number[][] }> = [];

      for (const p of chunk) {
        if (faceCancelledRef.current) break;
        while (facePausedRef.current && !faceCancelledRef.current) {
          await new Promise((r) => setTimeout(r, 300));
        }
        if (faceCancelledRef.current) break;

        try {
          const descriptors = await extractFaceDescriptorsFromUrl(
            buildMediaUrl(p.thumbKey)
          );
          totalFaces += descriptors.length;
          entries.push({ photoId: p.id, descriptors });
        } catch (err) {
          failedCount++;
          console.error("Face indexing failed for", p.originalFilename, err);
        }
        done++;
        setFaceIndexing({
          running: true,
          paused: facePausedRef.current,
          done,
          total: targets.length,
          facesFound: totalFaces,
        });
      }

      if (entries.length > 0) {
        try {
          await apiFetch(`/admin/events/${id}/faces`, {
            method: "POST",
            body: JSON.stringify({ entries }),
          });
        } catch (err) {
          saveError =
            err instanceof Error ? err.message : "Failed to save face descriptors";
          console.error("Failed to save face batch:", err);
          break;
        }
      }
    }

    setFaceIndexing((prev) =>
      prev ? { ...prev, running: false, paused: false } : null
    );
    if (saveError) {
      alert(`Face indexing stopped: ${saveError}`);
    } else if (failedCount > 0 && totalFaces === 0) {
      alert(
        `Could not load ${failedCount} photo(s) for face indexing. Check your media URL and try again.`
      );
    }
  }

  const loadPhotos = useCallback(
    async (folderId: string | null) => {
      if (!id) return;
      const all: PhotoItem[] = [];
      let offset = 0;
      const pageSize = 200;
      while (true) {
        const params = new URLSearchParams({
          limit: String(pageSize),
          offset: String(offset),
        });
        if (folderId) params.set("folderId", folderId);
        const res = await apiFetch<{ photos: PhotoItem[] }>(
          `/admin/events/${id}/photos?${params.toString()}`
        );
        all.push(...res.photos);
        if (res.photos.length < pageSize) break;
        offset += pageSize;
      }
      setPhotos(all);
    },
    [id]
  );

  const loadEvent = useCallback(
    async (isBackground = false) => {
      if (!id) return;
      try {
        const res = await apiFetch<{ event: EventItem }>(`/admin/events/${id}`);
        setEvent(res.event);
      } catch (err) {
        if (!isBackground && err instanceof ApiError && err.status === 401) {
          navigate("/login", { replace: true });
        }
      } finally {
        setLoading(false);
      }
    },
    [id, navigate]
  );

  useEffect(() => {
    void loadEvent();
    if (!id) return;
    apiFetch<{ selections: Array<{ photoId: string }> }>(`/admin/events/${id}/selections`)
      .then((res) => {
        const ids = new Set(res.selections.map((s) => s.photoId));
        setSelectedPhotoIds(ids);
        persistSelectionCache(ids);
        setEvent((prev) => (prev ? { ...prev, selectionCount: ids.size } : prev));
      })
      .catch(() => undefined);
  }, [loadEvent, id]);

  useEffect(() => {
    void loadPhotos(activeFolderId);
  }, [activeFolderId, loadPhotos]);

  useEffect(() => {
    if (!previewPhoto) return;
    setPreviewLoaded(false);

    // Silently preload next 3 and previous 1 full-resolution previews
    if (MEDIA_BASE) {
      const idx = photos.findIndex((p) => p.id === previewPhoto.id);
      if (idx >= 0) {
        const targets = [idx - 1, idx + 1, idx + 2, idx + 3];
        for (const t of targets) {
          const item = photos[t];
          if (!item) continue;
          const preload = new Image();
          preload.src = buildMediaUrl(item.previewKey);
        }
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPreviewPhoto(null);
      } else if (e.key === "ArrowLeft") {
        const idx = photos.findIndex((p) => p.id === previewPhoto!.id);
        if (idx > 0) setPreviewPhoto(photos[idx - 1]);
      } else if (e.key === "ArrowRight") {
        const idx = photos.findIndex((p) => p.id === previewPhoto!.id);
        if (idx >= 0 && idx < photos.length - 1) setPreviewPhoto(photos[idx + 1]);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewPhoto, photos]);

  async function handleAddFolder() {
    if (!id || !newFolderName.trim() || addingFolder) return;
    setAddingFolder(true);
    try {
      await apiFetch(`/admin/events/${id}/folders`, {
        method: "POST",
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setNewFolderName("");
      await loadEvent();
    } finally {
      setAddingFolder(false);
    }
  }

  async function handleSetCover(photoId: string) {
    if (!id) return;
    try {
      const res = await apiFetch<{ coverPhotoId: string; coverPhotoKey: string }>(
        `/admin/events/${id}/cover`,
        {
          method: "PATCH",
          body: JSON.stringify({ photoId }),
        }
      );
      setEvent((prev) =>
        prev
          ? { ...prev, coverPhotoId: res.coverPhotoId, coverPhotoKey: res.coverPhotoKey }
          : prev
      );
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Failed to set cover photo");
    }
  }

  async function handleDeletePhoto(photoId: string) {
    if (!id) return;
    await apiFetch(`/admin/events/${id}/photos/${photoId}`, {
      method: "DELETE",
    });
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setEvent((prev) =>
      prev ? { ...prev, photoCount: Math.max(0, prev.photoCount - 1) } : prev
    );
  }

  if (loading || !event) {
    return (
      <div className="min-h-screen bg-alabaster flex items-center justify-center text-sm text-stone">
        Loading event workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      {/* Top Studio Header */}
      <header className="bg-alabaster/90 backdrop-blur-md border-b border-hairline sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <Link
              to="/admin"
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors shrink-0"
              title="Back to Events"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-lg sm:text-xl text-ink truncate">
                  {event.name}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-mono uppercase tracking-wider bg-sage/10 text-sage border border-sage/25">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  {event.status}
                </span>
              </div>
              <p className="text-xs text-stone tabular-nums truncate">
                {event.clientName} &bull;{" "}
                <span className="text-ink font-medium">{event.photoCount}</span> photos
                &bull; Limit{" "}
                <span className="text-ink font-medium">{event.selectionLimit}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={() => void handleIndexFaces()}
              disabled={Boolean(faceIndexing?.running) || photos.length === 0 || !MEDIA_BASE}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-[11px] sm:text-xs font-medium text-ink disabled:opacity-40 transition-colors cursor-pointer"
              title="Scan photos in browser for guest Face Search"
            >
              <Sparkles className="w-3.5 h-3.5 text-bronze shrink-0" />
              <span className="whitespace-nowrap">
                {faceIndexing?.running
                  ? `Indexing ${faceIndexing.done}/${faceIndexing.total}...`
                  : faceIndexing
                    ? `Indexed (${faceIndexing.facesFound})`
                    : "Index Faces"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-[11px] sm:text-xs font-medium text-ink transition-colors cursor-pointer"
              title="Table QR Standee"
            >
              <QrCode className="w-3.5 h-3.5 text-bronze shrink-0" />
              <span className="hidden sm:inline">Table QR</span>
            </button>
            <Link
              to={`/admin/events/${event.id}/selections`}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-[11px] sm:text-xs font-medium text-ink transition-colors whitespace-nowrap"
            >
              <Heart className="w-3.5 h-3.5 text-bronze shrink-0" />
              <span>Selections ({event.selectionCount})</span>
            </Link>
            <Link
              to={`/g/${event.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-alabaster bg-ink hover:bg-ink/90 px-3 sm:px-4 py-1.5 sm:py-2 rounded-sm transition-colors whitespace-nowrap"
            >
              <span className="sm:hidden">Preview</span>
              <span className="hidden sm:inline">Preview Gallery</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {faceIndexing && faceIndexing.total > 0 && (
          <div className="bg-zinc-900/80 border border-indigo-500/30 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-mono text-zinc-200 tabular-nums">
                Indexed {faceIndexing.done} / {faceIndexing.total} ({faceIndexing.facesFound} faces)
              </span>
              {faceIndexing.running && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      facePausedRef.current = !facePausedRef.current;
                      setFaceIndexing((prev) =>
                        prev ? { ...prev, paused: facePausedRef.current } : null
                      );
                    }}
                    className="px-3 py-1 rounded-lg border border-white/15 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    {faceIndexing.paused ? "Resume" : "Pause"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      faceCancelledRef.current = true;
                    }}
                    className="px-3 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-500 transition-all duration-200"
                style={{
                  width: `${Math.round((faceIndexing.done / faceIndexing.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Bulk Uploader Card */}
        <ErrorBoundary>
          <BulkUploader
            eventId={event.id}
            folders={event.folders}
            selectedFolderId={activeFolderId}
            onFolderChange={setActiveFolderId}
            onUploadComplete={() => {
              void loadPhotos(activeFolderId);
              void loadEvent(true);
            }}
          />
        </ErrorBoundary>

        {/* Ceremony Folder Tabs + Uploaded Photo Grid */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-hairline">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-all cursor-pointer ${
                  activeFolderId === null
                    ? "bg-ink text-alabaster border-ink"
                    : "bg-alabaster text-stone border-hairline hover:border-ink/40 hover:text-ink"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>All Photos</span>
              </button>
              {event.folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setActiveFolderId(folder.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-all cursor-pointer ${
                    activeFolderId === folder.id
                      ? "bg-ink text-alabaster border-ink"
                      : "bg-alabaster text-stone border-hairline hover:border-ink/40 hover:text-ink"
                  }`}
                >
                  {folder.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddFolder();
                  }
                }}
                placeholder="New ceremony..."
                className="text-xs px-3 py-1.5 border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/60 focus:outline-none focus:border-ink transition-colors"
              />
              <button
                type="button"
                onClick={handleAddFolder}
                disabled={addingFolder || !newFolderName.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-bone border border-hairline rounded-sm text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40 transition-all cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-bronze" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-2 px-3.5 bg-bone/50 border border-hairline rounded-sm text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-bronze transition-colors cursor-pointer"
                >
                  <span
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center ${
                      selectedPhotoIds.size === photos.length && photos.length > 0
                        ? "bg-ink border-ink text-alabaster"
                        : "border-hairline bg-alabaster"
                    }`}
                  >
                    {selectedPhotoIds.size === photos.length && photos.length > 0 && (
                      <Check className="w-3 h-3" />
                    )}
                  </span>
                  <span>
                    {selectedPhotoIds.size === photos.length
                      ? "Deselect All"
                      : `Select All (${photos.length})`}
                  </span>
                </button>
                {selectedPhotoIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPhotoIds(new Set())}
                    className="text-stone hover:text-ink underline underline-offset-2 cursor-pointer"
                  >
                    Clear ({selectedPhotoIds.size})
                  </button>
                )}
              </div>

              {selectedPhotoIds.size > 0 && (
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleBulkDelete()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-700 hover:bg-red-800 text-white text-xs font-medium rounded-sm disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {bulkDeleting
                      ? "Deleting..."
                      : `Delete Selected (${selectedPhotoIds.size})`}
                  </span>
                </button>
              )}
            </div>
          )}

          {photos.length === 0 ? (
            <div className="bg-bone/40 border border-hairline rounded-sm py-20 px-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-sm bg-alabaster border border-hairline flex items-center justify-center mx-auto text-stone">
                <ImageIcon className="w-5 h-5" />
              </div>
              <p className="font-serif text-lg text-ink">No photos in this folder yet</p>
              <p className="text-xs text-stone max-w-sm mx-auto">
                Drag and drop JPEG, PNG, or WebP files above to start processing.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {photos.map((photo) => {
                const isSelected = selectedPhotoIds.has(photo.id);
                return (
                  <div
                    key={photo.id}
                    className={`group relative bg-alabaster border rounded-sm overflow-hidden transition-all ${
                      isSelected
                        ? "border-bronze ring-1 ring-bronze"
                        : "border-hairline hover:border-ink/35"
                    }`}
                  >
                    <div
                      onClick={() => setPreviewPhoto(photo)}
                      className="aspect-[4/3] relative overflow-hidden bg-bone cursor-pointer"
                    >
                      <BlurHashCanvas
                        hash={photo.blurhash}
                        width={photo.width}
                        height={photo.height}
                      />
                      {MEDIA_BASE && (
                        <img
                          src={buildMediaUrl(photo.thumbKey)}
                          alt={photo.originalFilename}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectPhoto(photo.id);
                        }}
                        title={isSelected ? "Deselect photo" : "Select photo"}
                        className={`absolute top-2 left-2 w-6 h-6 rounded-sm border flex items-center justify-center transition-all cursor-pointer ${
                          isSelected
                            ? "bg-bronze border-bronze text-paper opacity-100"
                            : "bg-black/60 border-white/30 text-paper opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePhoto(photo.id);
                        }}
                        title="Delete photo"
                        className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1.5 bg-black/75 backdrop-blur text-paper rounded-sm hover:bg-red-700 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="px-3 py-2 bg-alabaster border-t border-hairline flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-stone truncate">
                        {photo.originalFilename}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {showQrModal && (
        <QrCardModal
          eventName={event.name}
          clientName={event.clientName}
          slug={event.slug}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {previewPhoto && (() => {
        const currentIdx = photos.findIndex((p) => p.id === previewPhoto.id);
        const hasPrev = currentIdx > 0;
        const hasNext = currentIdx >= 0 && currentIdx < photos.length - 1;
        const isSelected = selectedPhotoIds.has(previewPhoto.id);

        return (
          <div
            onClick={() => setPreviewPhoto(null)}
            className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-md flex flex-col p-4 sm:p-6 text-white"
          >
            {/* Top Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-between gap-4 pb-4 border-b border-white/10"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white text-xs font-medium border border-white/10 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <div className="min-w-0">
                  <div className="font-mono text-xs text-zinc-100 truncate">
                    {previewPhoto.originalFilename}
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {currentIdx >= 0 ? `${currentIdx + 1} / ${photos.length} • ` : ""}
                    {previewPhoto.width} &times; {previewPhoto.height}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleSetCover(previewPhoto.id)}
                  title="Use this photo as the album cover"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    event.coverPhotoId === previewPhoto.id
                      ? "bg-bronze border-bronze text-paper"
                      : "bg-white/10 border-white/15 text-white hover:bg-white/20"
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${event.coverPhotoId === previewPhoto.id ? "fill-current" : ""}`}
                  />
                  <span>
                    {event.coverPhotoId === previewPhoto.id ? "Cover" : "Set Cover"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSelectPhoto(previewPhoto.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-amber-600 border-amber-500 text-white"
                      : "bg-white/10 border-white/15 text-white hover:bg-white/20"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSelected ? "Selected" : "Select"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = previewPhoto.id;
                    const nextPhoto = hasNext
                      ? photos[currentIdx + 1]
                      : hasPrev
                        ? photos[currentIdx - 1]
                        : null;
                    setPreviewPhoto(nextPhoto);
                    void handleDeletePhoto(targetId);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  title="Close (Esc)"
                  className="p-2 rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Main Stage with Previous / Next Controls */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex-1 flex items-center justify-center overflow-hidden pt-4"
            >
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => hasPrev && setPreviewPhoto(photos[currentIdx - 1])}
                title="Previous (←)"
                className="absolute left-2 sm:left-4 z-10 inline-flex items-center gap-1 px-3 py-2.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 text-white border border-white/15 disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-lg"
              >
                <ChevronLeft className="w-5 h-5" />
                <span className="hidden sm:inline text-xs font-medium pr-1">Prev</span>
              </button>

              {MEDIA_BASE && (
                <div className="relative flex items-center justify-center max-h-full max-w-full px-12 sm:px-24">
                  {/* Instant cached thumbnail so the previous photo never lingers */}
                  {!previewLoaded && (
                    <img
                      key={`thumb-${previewPhoto.id}`}
                      src={buildMediaUrl(previewPhoto.thumbKey)}
                      alt=""
                      aria-hidden="true"
                      className="max-h-[calc(100vh-8rem)] max-w-full object-contain rounded-xs blur-[1px] scale-[1.005]"
                    />
                  )}
                  <img
                    key={`preview-${previewPhoto.id}`}
                    src={buildMediaUrl(previewPhoto.previewKey)}
                    alt={previewPhoto.originalFilename}
                    decoding="async"
                    onLoad={() => setPreviewLoaded(true)}
                    className={`max-h-[calc(100vh-8rem)] max-w-full object-contain rounded-xs transition-opacity duration-150 ${
                      previewLoaded ? "opacity-100" : "opacity-0 absolute inset-0 m-auto"
                    }`}
                  />
                </div>
              )}

              <button
                type="button"
                disabled={!hasNext}
                onClick={() => hasNext && setPreviewPhoto(photos[currentIdx + 1])}
                title="Next (→)"
                className="absolute right-2 sm:right-4 z-10 inline-flex items-center gap-1 px-3 py-2.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 text-white border border-white/15 disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-lg"
              >
                <span className="hidden sm:inline text-xs font-medium pl-1">Next</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

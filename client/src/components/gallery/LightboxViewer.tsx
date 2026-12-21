import { useCallback, useEffect, useRef, useState, type FormEvent, type TouchEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Film,
  Heart,
  MessageSquare,
  Send,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  apiFetch,
  buildMediaUrl,
  MEDIA_BASE,
  type GalleryComment,
  type GalleryPhoto,
} from "../../lib/api";

interface LightboxViewerProps {
  slug: string;
  photos: GalleryPhoto[];
  currentIndex: number;
  locked: boolean;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onToggleHeart: (photo: GalleryPhoto) => void;
  onCommentAdded: (photoId: string) => void;
}

export default function LightboxViewer({
  slug,
  photos,
  currentIndex,
  locked,
  onClose,
  onNavigate,
  onToggleHeart,
  onCommentAdded,
}: LightboxViewerProps) {
  const photo = photos[currentIndex];
  const [zoomed, setZoomed] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareOffset, setCompareOffset] = useState(1);
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<GalleryComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const navigateTo = useCallback(
    (nextIndex: number) => {
      setZoomed(false);
      onNavigate(nextIndex);
    },
    [onNavigate]
  );

  // Keyboard shortcuts: Left, Right, H (heart), C (comments), Esc (close)
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        if (e.key === "Escape") onClose();
        return;
      }

      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && currentIndex > 0) {
        navigateTo(currentIndex - 1);
      } else if (e.key === "ArrowRight" && currentIndex < photos.length - 1) {
        navigateTo(currentIndex + 1);
      } else if ((e.key === "h" || e.key === "H" || e.key === " ") && !locked && photo) {
        if (e.key === " ") e.preventDefault();
        onToggleHeart(photo);
      } else if (e.key === "c" || e.key === "C") {
        setShowComments((s) => !s);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [currentIndex, photos.length, locked, photo, onClose, navigateTo, onToggleHeart]);

  // Preload next 3 and previous 1 previews silently
  useEffect(() => {
    if (!MEDIA_BASE) return;
    const indicesToPreload = [
      currentIndex - 1,
      currentIndex + 1,
      currentIndex + 2,
      currentIndex + 3,
    ];
    for (const idx of indicesToPreload) {
      const target = photos[idx];
      if (!target) continue;
      const img = new Image();
      img.src = buildMediaUrl(target.previewKey, slug);
    }
  }, [currentIndex, photos]);

  // Load comments when drawer is opened
  useEffect(() => {
    if (!showComments || !photo) return;
    apiFetch<{ comments: GalleryComment[] }>(
      `/gallery/${slug}/photos/${photo.id}/comments`
    )
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]));
  }, [showComments, slug, photo]);

  if (!photo) return null;

  const compareIdx = Math.min(
    photos.length - 1,
    Math.max(0, currentIndex + compareOffset)
  );
  const comparePhoto =
    compareMode && photos.length > 1 && compareIdx !== currentIndex
      ? photos[compareIdx]
      : compareMode && photos.length > 1
        ? photos[currentIndex > 0 ? currentIndex - 1 : 1]
        : null;

  // Windowed filmstrip slice around currentIndex for fast rendering
  const stripStart = Math.max(0, currentIndex - 7);
  const stripEnd = Math.min(photos.length, currentIndex + 8);
  const filmstripPhotos = photos.slice(stripStart, stripEnd);

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!commentText.trim() || !photo) return;
    setSendingComment(true);
    try {
      const res = await apiFetch<{ comment: GalleryComment }>(
        `/gallery/${slug}/comments`,
        {
          method: "POST",
          body: JSON.stringify({ photoId: photo.id, text: commentText.trim() }),
        }
      );
      setComments((prev) => [...prev, res.comment]);
      setCommentText("");
      onCommentAdded(photo.id);
    } finally {
      setSendingComment(false);
    }
  }

  function handleTouchStart(e: TouchEvent) {
    if (e.touches.length === 1 && !zoomed) {
      touchStartX.current = e.touches[0].clientX;
    }
  }

  function handleTouchEnd(e: TouchEvent) {
    if (touchStartX.current === null || zoomed) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (dx > 50 && currentIndex > 0) {
      navigateTo(currentIndex - 1);
    } else if (dx < -50 && currentIndex < photos.length - 1) {
      navigateTo(currentIndex + 1);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-darkroom text-alabaster flex flex-col select-none"
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top bar */}
      <div className="h-14 px-4 sm:px-6 flex items-center justify-between bg-darkroom-elevated/90 backdrop-blur-md border-b border-darkroom-hairline">
        <div className="flex items-center gap-3 text-xs text-alabaster/70 tabular-nums">
          <span className="font-serif text-sm text-alabaster hidden sm:inline">
            Mementa
          </span>
          <span className="font-mono text-alabaster sm:border-l sm:border-darkroom-hairline sm:pl-3">
            {currentIndex + 1} <span className="text-alabaster/45">/ {photos.length}</span>
          </span>
          <span className="font-mono text-[11px] text-alabaster/55 hidden md:inline border-l border-darkroom-hairline pl-3">
            {photo.originalFilename}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {photos.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setZoomed(false);
                setCompareOffset(1);
                setCompareMode((c) => !c);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs transition-colors cursor-pointer border ${
                compareMode
                  ? "bg-bronze/20 border-bronze text-bronze-soft"
                  : "border-transparent text-alabaster/70 hover:text-alabaster hover:bg-white/10"
              }`}
              title="Compare two photos side-by-side"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compare</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFilmstrip((f) => !f)}
            className={`p-2 rounded-sm transition-colors cursor-pointer hidden sm:inline-flex ${
              showFilmstrip
                ? "bg-white/10 text-alabaster"
                : "text-alabaster/65 hover:text-alabaster hover:bg-white/10"
            }`}
            title="Toggle filmstrip"
          >
            <Film className="w-4 h-4" />
          </button>

          {!compareMode && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="p-2 rounded-sm text-alabaster/70 hover:text-alabaster hover:bg-white/10 transition-colors cursor-pointer"
              title={zoomed ? "Zoom out" : "Zoom in"}
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowComments((s) => !s)}
            className={`p-2 rounded-sm relative transition-colors cursor-pointer ${
              showComments
                ? "bg-white/15 text-alabaster"
                : "text-alabaster/70 hover:text-alabaster hover:bg-white/10"
            }`}
            title="Editing notes"
          >
            <MessageSquare className="w-4 h-4" />
            {photo.commentCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-bronze" />
            )}
          </button>

          <button
            type="button"
            disabled={locked}
            onClick={() => onToggleHeart(photo)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-xs font-medium transition-colors duration-200 cursor-pointer ${
              photo.isSelected
                ? "bg-bronze text-alabaster hover:bg-bronze/90"
                : "bg-white/10 text-alabaster hover:bg-white/20"
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${photo.isSelected ? "fill-current" : ""}`} />
            {photo.isSelected ? "Selected" : "Select"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-sm text-alabaster/70 hover:text-alabaster hover:bg-white/10 transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main image stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-auto p-4 sm:p-6">
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={() => navigateTo(currentIndex - 1)}
            aria-label="Previous photo"
            className="hidden sm:flex absolute left-4 z-10 w-10 h-10 rounded-sm bg-darkroom-elevated/85 backdrop-blur-md border border-darkroom-hairline hover:border-alabaster/30 items-center justify-center text-alabaster transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {compareMode && comparePhoto ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-6xl w-full items-center">
            {[photo, comparePhoto].map((item, slot) => (
              <div
                key={`${slot}-${item.id}`}
                className="bg-darkroom-elevated border border-darkroom-hairline rounded-sm p-3 space-y-2.5"
              >
                <div className="relative flex items-center justify-center bg-darkroom rounded-sm overflow-hidden">
                  {MEDIA_BASE && (
                    <img
                      src={buildMediaUrl(item.previewKey, slug)}
                      alt={item.originalFilename}
                      draggable={false}
                      className="max-h-[calc(100vh-16rem)] w-full object-contain"
                    />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="font-mono text-[11px] text-alabaster/70 truncate">
                    {item.originalFilename}
                  </span>
                  <div className="flex items-center gap-2">
                    {slot === 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCompareOffset((o) =>
                            currentIndex + o + 1 < photos.length ? o + 1 : 1
                          )
                        }
                        className="text-[11px] text-alabaster/60 hover:text-alabaster underline underline-offset-2 cursor-pointer"
                      >
                        Next candidate
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => onToggleHeart(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                        item.isSelected
                          ? "bg-bronze text-alabaster"
                          : "bg-white/10 text-alabaster/80 hover:bg-white/20"
                      }`}
                    >
                      <Heart
                        className={`w-3 h-3 ${item.isSelected ? "fill-current" : ""}`}
                      />
                      <span>{item.isSelected ? "Selected" : "Select"}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : MEDIA_BASE ? (
          <img
            src={buildMediaUrl(photo.previewKey, slug)}
            alt={photo.originalFilename}
            draggable={false}
            onClick={() => setZoomed((z) => !z)}
            className={`transition-transform duration-200 ${
              zoomed
                ? "max-w-none w-[160vw] sm:w-[130vw] cursor-zoom-out"
                : `${
                    showFilmstrip
                      ? "max-h-[calc(100vh-14.5rem)]"
                      : "max-h-[calc(100vh-9.5rem)]"
                  } max-w-full object-contain cursor-zoom-in rounded-xs`
            }`}
          />
        ) : (
          <div className="text-xs text-alabaster/50">
            Configure VITE_MEDIA_URL to preview R2 images
          </div>
        )}

        {currentIndex < photos.length - 1 && (
          <button
            type="button"
            onClick={() => navigateTo(currentIndex + 1)}
            aria-label="Next photo"
            className="hidden sm:flex absolute right-4 z-10 w-10 h-10 rounded-sm bg-darkroom-elevated/85 backdrop-blur-md border border-darkroom-hairline hover:border-alabaster/30 items-center justify-center text-alabaster transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {/* Comments drawer */}
        {showComments && (
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-darkroom-elevated/95 backdrop-blur-xl border-l border-darkroom-hairline p-5 flex flex-col z-20 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-darkroom-hairline">
              <span className="text-[11px] uppercase tracking-[0.16em] text-alabaster/60 font-medium">
                Editing Notes
              </span>
              <button
                type="button"
                onClick={() => setShowComments(false)}
                className="p-1 rounded-sm text-alabaster/60 hover:text-alabaster hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {comments.length === 0 ? (
                <p className="text-xs text-alabaster/50">No notes on this photo yet.</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="bg-darkroom border border-darkroom-hairline rounded-sm p-3 text-xs space-y-1"
                  >
                    <div className="text-bronze-soft font-medium">{c.authorName}</div>
                    <div className="text-alabaster/90 leading-relaxed">{c.text}</div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddComment}
              className="pt-3.5 border-t border-darkroom-hairline flex gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="e.g. Please brighten face..."
                className="flex-1 bg-darkroom border border-darkroom-hairline rounded-sm px-3 py-2 text-xs text-alabaster placeholder:text-alabaster/40 focus:outline-none focus:border-bronze"
              />
              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                className="p-2 bg-bronze text-alabaster rounded-sm hover:bg-bronze/90 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip */}
      {showFilmstrip && MEDIA_BASE && photos.length > 1 && (
        <div className="hidden sm:flex h-20 px-6 items-center justify-center gap-2 border-t border-darkroom-hairline bg-darkroom-elevated/90 overflow-x-auto">
          {filmstripPhotos.map((item, offset) => {
            const idx = stripStart + offset;
            const isActive = idx === currentIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(idx)}
                className={`relative h-14 w-16 shrink-0 rounded-sm overflow-hidden transition-all cursor-pointer ${
                  isActive
                    ? "ring-2 ring-bronze opacity-100 scale-105"
                    : "opacity-55 hover:opacity-90"
                }`}
              >
                <img
                  src={buildMediaUrl(item.thumbKey, slug)}
                  alt={item.originalFilename}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                {item.isSelected && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-bronze ring-1 ring-darkroom" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Subtle desktop keyboard shortcut bar */}
      <div className="hidden sm:flex h-8 px-6 items-center justify-center gap-6 text-[11px] text-alabaster/45 border-t border-darkroom-hairline bg-darkroom">
        <span>← / → Navigate</span>
        <span>H Select</span>
        <span>C Notes</span>
        <span>Click photo to Zoom</span>
        <span>Esc Close</span>
      </div>
    </div>
  );
}

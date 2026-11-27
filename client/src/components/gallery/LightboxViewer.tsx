import { useEffect, useRef, useState, type FormEvent, type TouchEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageSquare,
  Send,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  apiFetch,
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
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<GalleryComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setZoomed(false);
  }, [currentIndex]);

  // Keyboard shortcuts: Left, Right, H (heart), Esc (close)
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
        onNavigate(currentIndex - 1);
      } else if (e.key === "ArrowRight" && currentIndex < photos.length - 1) {
        onNavigate(currentIndex + 1);
      } else if ((e.key === "h" || e.key === "H") && !locked && photo) {
        onToggleHeart(photo);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [currentIndex, photos.length, locked, photo, onClose, onNavigate, onToggleHeart]);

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
      img.src = `${MEDIA_BASE}/${target.previewKey}`;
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
      onNavigate(currentIndex - 1);
    } else if (dx < -50 && currentIndex < photos.length - 1) {
      onNavigate(currentIndex + 1);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#09090B] text-white flex flex-col select-none"
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top bar */}
      <div className="h-14 px-4 sm:px-6 flex items-center justify-between bg-zinc-950/75 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-3 text-xs text-zinc-300 tabular-nums">
          <span className="font-medium text-white">
            {currentIndex + 1} <span className="text-zinc-500">/ {photos.length}</span>
          </span>
          <span className="text-zinc-500 hidden sm:inline border-l border-white/10 pl-3">
            {photo.originalFilename}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title={zoomed ? "Zoom out" : "Zoom in"}
          >
            {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowComments((s) => !s)}
            className={`p-2 rounded-full relative transition-colors cursor-pointer ${
              showComments
                ? "bg-white/15 text-white"
                : "text-zinc-300 hover:text-white hover:bg-white/10"
            }`}
            title="Editing notes"
          >
            <MessageSquare className="w-4 h-4" />
            {photo.commentCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            disabled={locked}
            onClick={() => onToggleHeart(photo)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-200 cursor-pointer ${
              photo.isSelected
                ? "bg-rose-700 text-white hover:bg-rose-600"
                : "bg-white/10 text-zinc-200 hover:bg-white/20"
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${photo.isSelected ? "fill-white" : ""}`} />
            {photo.isSelected ? "Selected" : "Select"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main image stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-auto p-4 sm:p-8">
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={() => onNavigate(currentIndex - 1)}
            aria-label="Previous photo"
            className="hidden sm:flex absolute left-5 z-10 w-10 h-10 rounded-full bg-zinc-900/70 backdrop-blur-md border border-white/10 hover:bg-zinc-800 items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {MEDIA_BASE ? (
          <img
            src={`${MEDIA_BASE}/${photo.previewKey}`}
            alt={photo.originalFilename}
            draggable={false}
            onClick={() => setZoomed((z) => !z)}
            className={`transition-transform duration-200 ${
              zoomed
                ? "max-w-none w-[160vw] sm:w-[130vw] cursor-zoom-out"
                : "max-h-[calc(100vh-9.5rem)] max-w-full object-contain cursor-zoom-in rounded-xs"
            }`}
          />
        ) : (
          <div className="text-xs text-zinc-500">
            Configure VITE_MEDIA_URL to preview R2 images
          </div>
        )}

        {currentIndex < photos.length - 1 && (
          <button
            type="button"
            onClick={() => onNavigate(currentIndex + 1)}
            aria-label="Next photo"
            className="hidden sm:flex absolute right-5 z-10 w-10 h-10 rounded-full bg-zinc-900/70 backdrop-blur-md border border-white/10 hover:bg-zinc-800 items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {/* Comments drawer */}
        {showComments && (
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-zinc-900/95 backdrop-blur-xl border-l border-white/10 p-5 flex flex-col z-20 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
              <span className="text-[11px] uppercase tracking-[0.16em] text-zinc-400 font-medium">
                Editing Notes
              </span>
              <button
                type="button"
                onClick={() => setShowComments(false)}
                className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {comments.length === 0 ? (
                <p className="text-xs text-zinc-500">No notes on this photo yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="bg-white/5 border border-white/5 rounded-lg p-3 text-xs space-y-1">
                    <div className="text-zinc-400 font-medium">{c.authorName}</div>
                    <div className="text-zinc-100 leading-relaxed">{c.text}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="pt-3.5 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="e.g. Please brighten face..."
                className="flex-1 bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                className="p-2 bg-white text-zinc-900 rounded-lg hover:bg-zinc-200 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Subtle desktop keyboard shortcut bar */}
      <div className="hidden sm:flex h-9 px-6 items-center justify-center gap-6 text-[11px] text-zinc-500 border-t border-white/5 bg-zinc-950/60">
        <span>← / → Navigate</span>
        <span>H Select</span>
        <span>Click photo to Zoom</span>
        <span>Esc Close</span>
      </div>
    </div>
  );
}

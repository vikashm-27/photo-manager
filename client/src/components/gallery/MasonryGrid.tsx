import { useEffect, useMemo, useRef, useState } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { decode } from "blurhash";
import { Heart, MessageSquare } from "lucide-react";
import { buildMediaUrl, MEDIA_BASE, type GalleryPhoto } from "../../lib/api";

interface MasonryGridProps {
  slug: string;
  photos: GalleryPhoto[];
  locked: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onToggleHeart: (photo: GalleryPhoto) => void;
  onOpenLightbox: (index: number) => void;
}

function BlurHashBg({ hash }: { hash: string }) {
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
      className="absolute inset-0 w-full h-full object-cover"
    />
  );
}

function useColumnCount() {
  const [cols, setCols] = useState(() => {
    if (typeof window === "undefined") return 3;
    if (window.innerWidth < 640) return 2;
    if (window.innerWidth < 1024) return 3;
    return 4;
  });

  useEffect(() => {
    function onResize() {
      if (window.innerWidth < 640) setCols(2);
      else if (window.innerWidth < 1024) setCols(3);
      else setCols(4);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return cols;
}

export default function MasonryGrid({
  slug,
  photos,
  locked,
  hasMore,
  loadingMore,
  onLoadMore,
  onToggleHeart,
  onOpenLightbox,
}: MasonryGridProps) {
  const cols = useColumnCount();
  const listRef = useRef<HTMLDivElement>(null);
  const [resumeOffset, setResumeOffset] = useState<number | null>(null);

  // Check saved scroll position once on mount
  useEffect(() => {
    const saved = localStorage.getItem(`gallery_scroll_${slug}`);
    if (saved) {
      const val = Number(saved);
      if (val > 400) setResumeOffset(val);
    }
  }, [slug]);

  // Save scroll position periodically
  useEffect(() => {
    let timer: number | undefined;
    function handleScroll() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        localStorage.setItem(`gallery_scroll_${slug}`, String(window.scrollY));
      }, 300);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.clearTimeout(timer);
    };
  }, [slug]);

  const rows = useMemo(() => {
    const chunked: Array<Array<{ photo: GalleryPhoto; index: number }>> = [];
    for (let i = 0; i < photos.length; i += cols) {
      chunked.push(
        photos.slice(i, i + cols).map((photo, offset) => ({
          photo,
          index: i + offset,
        }))
      );
    }
    return chunked;
  }, [photos, cols]);

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => 280,
    overscan: 4,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  const virtualItems = virtualizer.getVirtualItems();

  // Trigger cursor pagination near the bottom
  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (last.index >= rows.length - 3 && hasMore && !loadingMore) {
      onLoadMore();
    }
  }, [virtualItems, rows.length, hasMore, loadingMore, onLoadMore]);

  return (
    <div ref={listRef} className="relative">
      {resumeOffset !== null && (
        <div className="mb-5 flex justify-center">
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: resumeOffset, behavior: "smooth" });
              setResumeOffset(null);
            }}
            className="px-4 py-2 bg-white border border-stone-200 rounded-full text-xs font-medium text-zinc-700 shadow-sm hover:border-zinc-400 hover:text-zinc-900 transition-colors duration-200 cursor-pointer"
          >
            Resume where you left off
          </button>
        </div>
      )}

      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualItems.map((virtualRow) => {
          const rowItems = rows[virtualRow.index];
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${
                  virtualRow.start - virtualizer.options.scrollMargin
                }px)`,
              }}
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 pb-3.5"
            >
              {rowItems.map(({ photo, index }) => (
                <div
                  key={photo.id}
                  className={`group relative bg-stone-100 rounded-md overflow-hidden select-none ring-1 transition-all duration-200 ${
                    photo.isSelected
                      ? "ring-rose-700/70 shadow-sm"
                      : "ring-stone-200/60 hover:ring-stone-300"
                  }`}
                  style={{
                    aspectRatio: `${photo.width} / ${photo.height}`,
                    WebkitTouchCallout: "none",
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <BlurHashBg hash={photo.blurhash} />

                  {MEDIA_BASE && (
                    <img
                      src={buildMediaUrl(photo.thumbKey, slug)}
                      alt={photo.originalFilename}
                      loading="lazy"
                      draggable={false}
                      onClick={() => onOpenLightbox(index)}
                      onLoad={(e) => {
                        e.currentTarget.style.opacity = "1";
                      }}
                      className="relative w-full h-full object-cover cursor-zoom-in opacity-0 transition-opacity duration-300"
                      onError={(e) => {
                        e.currentTarget.style.opacity = "0";
                      }}
                    />
                  )}

                  {!MEDIA_BASE && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(index)}
                      className="relative w-full h-full cursor-zoom-in"
                      aria-label={photo.originalFilename}
                    />
                  )}

                  {/* Subtle hover scrim */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

                  {/* Heart toggle */}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleHeart(photo);
                    }}
                    aria-label={photo.isSelected ? "Unselect photo" : "Select photo"}
                    className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
                      photo.isSelected
                        ? "bg-white/95 text-rose-700 shadow-sm"
                        : "bg-zinc-950/50 backdrop-blur-xs text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-zinc-950/75"
                    } ${locked ? "cursor-default" : ""}`}
                  >
                    <Heart
                      className={`w-4 h-4 ${photo.isSelected ? "fill-rose-700" : ""}`}
                    />
                  </button>

                  {photo.commentCount > 0 && (
                    <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-0.5 bg-zinc-950/65 backdrop-blur-xs text-white text-[10px] font-medium rounded-full inline-flex items-center gap-1 tabular-nums">
                      <MessageSquare className="w-3 h-3" />
                      {photo.commentCount}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {loadingMore && (
        <div className="py-6 text-center text-xs text-stone-400">
          Loading more photos...
        </div>
      )}
    </div>
  );
}

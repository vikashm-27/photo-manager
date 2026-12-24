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

const GAP_PX = 10;

function getTargetRowHeight(width: number): number {
  if (width < 640) return 170;
  if (width < 1024) return 220;
  return 280;
}

function getAspectRatio(photo: GalleryPhoto): number {
  if (photo.width > 0 && photo.height > 0) {
    const raw = photo.width / photo.height;
    return Math.min(2.6, Math.max(0.55, raw));
  }
  return 1.5;
}

interface JustifiedItem {
  photo: GalleryPhoto;
  index: number;
  width: number;
  height: number;
}

interface JustifiedRow {
  height: number;
  items: JustifiedItem[];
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

function PhotoTile({
  slug,
  item,
  locked,
  onToggleHeart,
  onOpenLightbox,
}: {
  slug: string;
  item: JustifiedItem;
  locked: boolean;
  onToggleHeart: (photo: GalleryPhoto) => void;
  onOpenLightbox: (index: number) => void;
}) {
  const { photo, index, width, height } = item;
  const [loaded, setLoaded] = useState(false);

  return (
    <div
      style={{ width: `${width}px`, height: `${height}px` }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`group relative overflow-hidden rounded-xs bg-bone shrink-0 select-none cursor-pointer transition-all duration-200 ${
        photo.isSelected ? "ring-2 ring-bronze ring-inset" : ""
      }`}
      onClick={() => onOpenLightbox(index)}
    >
      <BlurHashBg hash={photo.blurhash} />
      {MEDIA_BASE && (
        <img
          src={buildMediaUrl(photo.thumbKey, slug)}
          alt={photo.originalFilename}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Top-right heart button */}
      <button
        type="button"
        disabled={locked}
        onClick={(e) => {
          e.stopPropagation();
          onToggleHeart(photo);
        }}
        aria-label={photo.isSelected ? "Deselect photo" : "Select photo"}
        className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer disabled:cursor-default ${
          photo.isSelected
            ? "bg-bronze text-paper shadow-sm scale-105"
            : "bg-darkroom/45 backdrop-blur-sm text-paper hover:bg-darkroom/70 opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
        }`}
      >
        <Heart className={`w-4 h-4 ${photo.isSelected ? "fill-current" : ""}`} />
      </button>

      {/* Subtle comment dot badge */}
      {photo.commentCount > 0 && (
        <div
          title={`${photo.commentCount} note(s)`}
          className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-darkroom/55 backdrop-blur-sm text-paper text-[10px] font-mono"
        >
          <MessageSquare className="w-2.5 h-2.5" />
          <span>{photo.commentCount}</span>
        </div>
      )}
    </div>
  );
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
  const listRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window === "undefined" ? 1200 : Math.min(window.innerWidth - 32, 1280)
  );

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width || 0);
      if (next > 0) setContainerWidth(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = useMemo<JustifiedRow[]>(() => {
    if (photos.length === 0 || containerWidth <= 0) return [];
    const targetHeight = getTargetRowHeight(containerWidth);
    const result: JustifiedRow[] = [];
    let current: Array<{ photo: GalleryPhoto; index: number; ratio: number }> = [];
    let ratioSum = 0;

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const ratio = getAspectRatio(photo);
      current.push({ photo, index: i, ratio });
      ratioSum += ratio;

      const totalGap = (current.length - 1) * GAP_PX;
      const naturalRowWidth = ratioSum * targetHeight + totalGap;

      if (naturalRowWidth >= containerWidth) {
        const availableWidth = Math.max(1, containerWidth - totalGap);
        const exactHeight = Math.round(availableWidth / ratioSum);
        let usedWidth = 0;
        const items: JustifiedItem[] = current.map((entry, idx) => {
          const isLast = idx === current.length - 1;
          const w = isLast
            ? Math.max(1, availableWidth - usedWidth)
            : Math.round(entry.ratio * exactHeight);
          usedWidth += w;
          return {
            photo: entry.photo,
            index: entry.index,
            width: w,
            height: exactHeight,
          };
        });
        result.push({ height: exactHeight, items });
        current = [];
        ratioSum = 0;
      }
    }

    // Final incomplete row: keep left-aligned at target height instead of stretching
    if (current.length > 0) {
      const items: JustifiedItem[] = current.map((entry) => ({
        photo: entry.photo,
        index: entry.index,
        width: Math.round(entry.ratio * targetHeight),
        height: targetHeight,
      }));
      result.push({ height: targetHeight, items });
    }

    return result;
  }, [photos, containerWidth]);

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: (i) => (rows[i]?.height ?? 260) + GAP_PX,
    overscan: 4,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (last.index >= rows.length - 2 && hasMore && !loadingMore) {
      onLoadMore();
    }
  }, [virtualItems, rows.length, hasMore, loadingMore, onLoadMore]);

  return (
    <div ref={listRef} className="w-full pb-32">
      <div
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualItems.map((vRow) => {
          const row = rows[vRow.index];
          if (!row) return null;
          return (
            <div
              key={vRow.key}
              className="absolute top-0 left-0 w-full flex"
              style={{
                gap: `${GAP_PX}px`,
                height: `${row.height}px`,
                transform: `translateY(${vRow.start - virtualizer.options.scrollMargin}px)`,
              }}
            >
              {row.items.map((item) => (
                <PhotoTile
                  key={item.photo.id}
                  slug={slug}
                  item={item}
                  locked={locked}
                  onToggleHeart={onToggleHeart}
                  onOpenLightbox={onOpenLightbox}
                />
              ))}
            </div>
          );
        })}
      </div>

      {loadingMore && (
        <div className="py-8 text-center text-xs text-stone">
          Loading more photographs...
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { Check, Eye, Heart, Lock, X } from "lucide-react";
import { buildMediaUrl, MEDIA_BASE, type GalleryPhoto } from "../../lib/api";

interface SelectionBarProps {
  slug?: string;
  totalSelected: number;
  selectionLimit: number;
  status: "draft" | "ready" | "submitted" | "locked";
  submitting: boolean;
  selectedPhotos: GalleryPhoto[];
  onToggleHeart: (photo: GalleryPhoto) => void;
  onJumpToPhoto: (photoId: string) => void;
  onSubmitFinal: () => Promise<void>;
}

export default function SelectionBar({
  slug,
  totalSelected,
  selectionLimit,
  status,
  submitting,
  selectedPhotos,
  onToggleHeart,
  onJumpToPhoto,
  onSubmitFinal,
}: SelectionBarProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const isLocked = status === "submitted" || status === "locked";
  const pct = Math.min(100, Math.round((totalSelected / Math.max(selectionLimit, 1)) * 100));
  const atLimit = totalSelected >= selectionLimit;

  return (
    <>
      {/* Floating Bottom Selection Dock */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl">
        <div className="bg-ink/95 backdrop-blur-md text-alabaster border border-white/15 rounded-sm px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Heart
              className={`w-4 h-4 shrink-0 transition-colors duration-200 ${
                atLimit
                  ? "text-bronze-soft fill-bronze-soft"
                  : totalSelected > 0
                    ? "text-bronze-soft fill-bronze-soft/30"
                    : "text-alabaster/50"
              }`}
            />
            <div className="text-xs tracking-tight whitespace-nowrap">
              <span className="font-semibold text-alabaster tabular-nums">
                {totalSelected}
              </span>
              <span className="text-alabaster/55 tabular-nums"> / {selectionLimit}</span>
              <span className="text-alabaster/65 ml-1.5 hidden sm:inline">Selected</span>
            </div>
            <div className="w-16 h-1 bg-white/15 rounded-sm overflow-hidden hidden sm:block">
              <div
                className={`h-full transition-all duration-300 ${
                  atLimit ? "bg-sage" : "bg-bronze-soft"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {totalSelected > 0 && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 text-alabaster/90 text-xs font-medium rounded-sm hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Review Selection</span>
                <span className="sm:hidden">Review</span>
              </button>
            )}

            {isLocked ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 text-alabaster/80 text-xs font-medium rounded-sm border border-white/15">
                <Lock className="w-3 h-3" />
                Submitted
              </span>
            ) : (
              <button
                type="button"
                disabled={totalSelected === 0}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-bronze text-paper text-xs font-medium tracking-wide rounded-sm hover:bg-bronze/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Submit Album</span>
                <span className="sm:hidden">Submit</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Review Selection Slide-Over Drawer */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-alabaster text-ink border-l border-hairline h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-hairline flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-bronze font-medium">
                  Album Shortlist
                </p>
                <h3 className="font-serif text-xl text-ink mt-0.5 tabular-nums">
                  {totalSelected} of {selectionLimit} Selected
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                aria-label="Close review drawer"
                className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {selectedPhotos.length === 0 ? (
                <p className="text-xs text-stone text-center py-12">
                  Selected photos in the current view will appear here.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {selectedPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group bg-bone/50 border border-hairline rounded-sm overflow-hidden"
                    >
                      <div className="relative aspect-[4/3] bg-bone">
                        {MEDIA_BASE && (
                          <img
                            src={buildMediaUrl(photo.thumbKey, slug)}
                            alt={photo.originalFilename}
                            loading="lazy"
                            onClick={() => {
                              setReviewOpen(false);
                              onJumpToPhoto(photo.id);
                            }}
                            className="w-full h-full object-cover cursor-pointer"
                          />
                        )}
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => onToggleHeart(photo)}
                            title="Remove from selection"
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-bronze text-paper flex items-center justify-center shadow-sm hover:bg-ink hover:text-alabaster transition-colors cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5 fill-current" />
                          </button>
                        )}
                      </div>
                      <div className="px-2.5 py-1.5 text-[10px] font-mono text-stone truncate border-t border-hairline">
                        {photo.originalFilename}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isLocked && (
              <div className="p-5 border-t border-hairline bg-bone/50 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-stone hover:text-ink transition-colors cursor-pointer"
                >
                  Keep Browsing
                </button>
                <button
                  type="button"
                  disabled={totalSelected === 0}
                  onClick={() => {
                    setReviewOpen(false);
                    setConfirmOpen(true);
                  }}
                  className="px-5 py-2.5 bg-ink text-alabaster text-xs font-medium rounded-sm hover:bg-ink/90 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Submit Album
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Final Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-alabaster border border-hairline rounded-sm w-full max-w-md p-7 space-y-5 shadow-2xl text-ink">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-bronze font-medium">
                  Final Proofing
                </p>
                <h3 className="font-serif text-2xl text-ink mt-1">
                  Submit Your Selection
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-stone leading-relaxed">
              You have selected{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {totalSelected}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {selectionLimit}
              </strong>{" "}
              photos. Submitting locks your choices and notifies Mementa to begin
              designing your album.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone hover:text-ink transition-colors cursor-pointer"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  await onSubmitFinal();
                  setConfirmOpen(false);
                }}
                className="px-5 py-2.5 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-sm hover:bg-ink/90 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? "Submitting..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

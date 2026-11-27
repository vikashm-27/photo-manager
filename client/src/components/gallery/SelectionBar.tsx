import { useState } from "react";
import { Check, Heart, Lock, X } from "lucide-react";

interface SelectionBarProps {
  totalSelected: number;
  selectionLimit: number;
  status: "draft" | "ready" | "submitted" | "locked";
  submitting: boolean;
  onSubmitFinal: () => Promise<void>;
}

export default function SelectionBar({
  totalSelected,
  selectionLimit,
  status,
  submitting,
  onSubmitFinal,
}: SelectionBarProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isLocked = status === "submitted" || status === "locked";
  const pct = Math.min(100, Math.round((totalSelected / Math.max(selectionLimit, 1)) * 100));
  const atLimit = totalSelected >= selectionLimit;

  return (
    <>
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white border border-stone-200/80 shadow-2xs">
          <Heart
            className={`w-3.5 h-3.5 transition-colors duration-200 ${
              atLimit
                ? "text-rose-700 fill-rose-700"
                : totalSelected > 0
                  ? "text-rose-700 fill-rose-700/20"
                  : "text-zinc-500"
            }`}
          />
          <div className="text-xs tracking-tight">
            <span className="font-semibold text-zinc-900 tabular-nums">
              {totalSelected}
            </span>
            <span className="text-zinc-400 tabular-nums"> / {selectionLimit}</span>
            <span className="text-zinc-500 ml-1.5 hidden sm:inline">selected</span>
          </div>
          <div className="w-16 h-1 bg-stone-100 rounded-full overflow-hidden hidden md:block">
            <div
              className={`h-full transition-all duration-300 ${
                atLimit ? "bg-rose-700" : "bg-zinc-900"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {isLocked ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-100 text-zinc-600 text-xs font-medium rounded-full border border-stone-200">
            <Lock className="w-3 h-3" />
            Submitted
          </span>
        ) : (
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <Check className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Review &amp; Submit</span>
            <span className="sm:hidden">Submit</span>
          </button>
        )}
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-md p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-400 font-medium">
                  Final Proofing
                </p>
                <h3 className="font-serif text-2xl text-zinc-900 mt-1">
                  Submit Your Selection
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-zinc-600 leading-relaxed">
              You have selected{" "}
              <strong className="font-semibold text-zinc-900 tabular-nums">
                {totalSelected}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-zinc-900 tabular-nums">
                {selectionLimit}
              </strong>{" "}
              photos. Submitting locks your choices and notifies the studio to begin
              designing your album.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 transition-colors cursor-pointer"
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
                className="px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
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

import { useState } from "react";
import { Check, Copy, Download, FileText, Terminal } from "lucide-react";
import { API_BASE, apiFetch } from "../../lib/api";

interface ExportToolbarProps {
  eventId: string;
  totalSelected: number;
}

export default function ExportToolbar({
  eventId,
  totalSelected,
}: ExportToolbarProps) {
  const [copiedLr, setCopiedLr] = useState(false);

  async function handleCopyLightroom() {
    const res = await apiFetch<{ filterString: string }>(
      `/admin/events/${eventId}/export?format=lightroom`
    );
    await navigator.clipboard.writeText(res.filterString);
    setCopiedLr(true);
    window.setTimeout(() => setCopiedLr(false), 2500);
  }

  function triggerDownload(format: string) {
    window.open(
      `${API_BASE}/admin/events/${eventId}/export?format=${format}`,
      "_blank"
    );
  }

  return (
    <div className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg text-zinc-900">
            1-Click Album Editor Export
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            For auto-copy scripts, download <code>selected.txt</code> and place it in the same folder as the script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("txt")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-stone-200 rounded-full text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            selected.txt
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-stone-200 rounded-full text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV (with comments)
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={handleCopyLightroom}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-stone-200 rounded-full text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {copiedLr ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copied Lightroom Filter
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Lightroom Filter
              </>
            )}
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("bat")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-zinc-900 text-white rounded-full text-xs font-medium hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            Windows .bat
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("command")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-zinc-900 text-white rounded-full text-xs font-medium hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            Mac .command
          </button>
        </div>
      </div>
    </div>
  );
}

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
    <div className="bg-bone/50 border border-hairline rounded-sm p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg text-ink tracking-tight">
            One-Click Album Editor Export
          </h2>
          <p className="text-xs text-stone mt-0.5">
            Download{" "}
            <code className="px-1.5 py-0.5 rounded-sm bg-alabaster border border-hairline text-bronze font-mono text-[11px]">
              selected.txt
            </code>{" "}
            and place it in the same folder as the copy script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("txt")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-alabaster rounded-sm text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-stone" />
            selected.txt
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-alabaster rounded-sm text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-stone" />
            CSV (with comments)
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={handleCopyLightroom}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-alabaster rounded-sm text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {copiedLr ? (
              <>
                <Check className="w-3.5 h-3.5 text-sage" />
                <span className="text-sage">Copied Lightroom Filter</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-stone" />
                Copy Lightroom Filter
              </>
            )}
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("bat")}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-ink text-alabaster rounded-sm text-xs font-medium hover:bg-ink/90 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            Windows .bat
          </button>

          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => triggerDownload("command")}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-bronze text-alabaster rounded-sm text-xs font-medium hover:bg-bronze/90 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            Mac .command
          </button>
        </div>
      </div>
    </div>
  );
}

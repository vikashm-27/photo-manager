import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Heart, MessageSquare, Unlock } from "lucide-react";
import { apiFetch, ApiError, buildMediaUrl, MEDIA_BASE } from "../../lib/api";
import ExportToolbar from "../../components/admin/ExportToolbar";

interface SelectionItem {
  photoId: string;
  originalFilename: string;
  thumbKey: string;
  previewKey: string;
  width: number;
  height: number;
  blurhash: string;
  folderName: string;
  comments: string[];
}

export default function EventSelections() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [eventInfo, setEventInfo] = useState<{
    id: string;
    name: string;
    status: string;
    selectionLimit: number;
  } | null>(null);
  const [items, setItems] = useState<SelectionItem[]>([]);
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<{
        event: { id: string; name: string; status: string; selectionLimit: number };
        selections: SelectionItem[];
      }>(`/admin/events/${id}/selections`);
      setEventInfo(res.event);
      setItems(res.selections);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true });
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUnlock() {
    if (!id) return;
    await apiFetch(`/admin/events/${id}/unlock`, { method: "PATCH" });
    setEventInfo((prev) => (prev ? { ...prev, status: "ready" } : prev));
  }

  const folderNames = useMemo(
    () => Array.from(new Set(items.map((i) => i.folderName).filter(Boolean))),
    [items]
  );

  const visibleItems = useMemo(
    () =>
      folderFilter === "all"
        ? items
        : items.filter((i) => i.folderName === folderFilter),
    [items, folderFilter]
  );

  if (loading || !eventInfo) {
    return (
      <div className="min-h-screen bg-alabaster flex items-center justify-center text-sm text-stone">
        Loading selections...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      <header className="bg-alabaster/90 backdrop-blur-md border-b border-hairline sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              to={`/admin/events/${eventInfo.id}`}
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors shrink-0"
              title="Back to Upload Workspace"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-xl text-ink truncate">
                {eventInfo.name} &mdash; Client Selections
              </h1>
              <p className="text-xs text-stone tabular-nums">
                <span className="text-bronze font-semibold">{items.length}</span> /{" "}
                {eventInfo.selectionLimit} selected &bull; Status:{" "}
                <span className="capitalize text-ink">{eventInfo.status}</span>
              </p>
            </div>
          </div>

          {eventInfo.status === "submitted" && (
            <button
              type="button"
              onClick={handleUnlock}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-bronze/30 bg-bronze/10 rounded-sm text-xs font-medium text-bronze hover:bg-bronze/15 transition-colors cursor-pointer shrink-0"
            >
              <Unlock className="w-3.5 h-3.5" />
              Unlock for Client Changes
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <ExportToolbar eventId={eventInfo.id} totalSelected={items.length} />

        {folderNames.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFolderFilter("all")}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                folderFilter === "all"
                  ? "bg-ink text-alabaster border-ink"
                  : "bg-alabaster text-stone border-hairline hover:text-ink"
              }`}
            >
              All ({items.length})
            </button>
            {folderNames.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setFolderFilter(name)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                  folderFilter === name
                    ? "bg-ink text-alabaster border-ink"
                    : "bg-alabaster text-stone border-hairline hover:text-ink"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {visibleItems.length === 0 ? (
          <div className="bg-bone/40 border border-hairline rounded-sm py-20 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-sm bg-alabaster border border-hairline flex items-center justify-center mx-auto text-stone">
              <Heart className="w-5 h-5" />
            </div>
            <p className="font-serif text-lg text-ink">
              No photos have been selected by the client yet
            </p>
            <p className="text-xs text-stone">
              Share the gallery link with your client to start receiving album selections.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {visibleItems.map((item) => (
              <div
                key={item.photoId}
                className="bg-alabaster border border-hairline rounded-sm overflow-hidden flex flex-col hover:border-ink/35 transition-colors"
              >
                <div className="aspect-[4/3] bg-bone relative overflow-hidden">
                  {MEDIA_BASE && (
                    <img
                      src={buildMediaUrl(item.thumbKey)}
                      alt={item.originalFilename}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/75 text-paper text-[10px] rounded-sm">
                    {item.folderName}
                  </span>
                </div>
                <div className="p-3 space-y-2">
                  <div className="text-[11px] font-mono text-ink truncate">
                    {item.originalFilename}
                  </div>
                  {item.comments.length > 0 && (
                    <div className="text-[10px] text-amber-900 bg-amber-50 border border-amber-200 rounded-sm px-2.5 py-1.5 flex items-start gap-1.5">
                      <MessageSquare className="w-3 h-3 shrink-0 mt-0.5 text-bronze" />
                      <span>{item.comments.join(" | ")}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

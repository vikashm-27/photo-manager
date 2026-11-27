import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MessageSquare, Unlock } from "lucide-react";
import { apiFetch, ApiError, MEDIA_BASE } from "../../lib/api";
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

  if (loading || !eventInfo) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-400">
        Loading selections...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <header className="bg-white/90 backdrop-blur-md border-b border-stone-200/80 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to={`/admin/events/${eventInfo.id}`}
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-serif text-xl text-zinc-900">
                {eventInfo.name} — Client Selections
              </h1>
              <p className="text-xs text-zinc-500 tabular-nums">
                {items.length} / {eventInfo.selectionLimit} selected &bull; Status:{" "}
                <span className="capitalize">{eventInfo.status}</span>
              </p>
            </div>
          </div>

          {eventInfo.status === "submitted" && (
            <button
              type="button"
              onClick={handleUnlock}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 border border-stone-200 bg-white rounded-full text-xs font-medium text-zinc-700 hover:border-zinc-400 transition-colors cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              Unlock for Client Changes
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <ExportToolbar eventId={eventInfo.id} totalSelected={items.length} />

        {items.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-lg py-16 text-center text-sm text-stone-400">
            No photos have been selected by the client yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {items.map((item) => (
              <div
                key={item.photoId}
                className="bg-white border border-stone-200 rounded overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden">
                  {MEDIA_BASE && (
                    <img
                      src={`${MEDIA_BASE}/${item.thumbKey}`}
                      alt={item.originalFilename}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 bg-stone-900/70 text-white text-[10px] rounded">
                    {item.folderName}
                  </span>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="text-[11px] font-medium text-stone-800 truncate">
                    {item.originalFilename}
                  </div>
                  {item.comments.length > 0 && (
                    <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-100 rounded px-2 py-1 flex items-start gap-1">
                      <MessageSquare className="w-3 h-3 shrink-0 mt-0.5" />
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

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { decode } from "blurhash";
import { ArrowLeft, FolderPlus, Trash2 } from "lucide-react";
import {
  apiFetch,
  ApiError,
  MEDIA_BASE,
  type EventItem,
  type PhotoItem,
} from "../../lib/api";
import BulkUploader from "../../components/admin/BulkUploader";

function BlurHashCanvas({ hash, width, height }: { hash: string; width: number; height: number }) {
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
      style={{ aspectRatio: `${width} / ${height}` }}
      className="w-full h-full object-cover"
    />
  );
}

export default function EventUpload() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [loading, setLoading] = useState(true);

  const loadPhotos = useCallback(
    async (folderId: string | null) => {
      if (!id) return;
      const query = folderId ? `?folderId=${encodeURIComponent(folderId)}` : "";
      const res = await apiFetch<{ photos: PhotoItem[] }>(
        `/admin/events/${id}/photos${query}`
      );
      setPhotos(res.photos);
    },
    [id]
  );

  const loadEvent = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<{ event: EventItem }>(`/admin/events/${id}`);
      setEvent(res.event);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true });
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  useEffect(() => {
    void loadPhotos(activeFolderId);
  }, [activeFolderId, loadPhotos]);

  async function handleAddFolder() {
    if (!id || !newFolderName.trim()) return;
    await apiFetch(`/admin/events/${id}/folders`, {
      method: "POST",
      body: JSON.stringify({ name: newFolderName.trim() }),
    });
    setNewFolderName("");
    await loadEvent();
  }

  async function handleDeletePhoto(photoId: string) {
    if (!id) return;
    await apiFetch(`/admin/events/${id}/photos/${photoId}`, {
      method: "DELETE",
    });
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setEvent((prev) =>
      prev ? { ...prev, photoCount: Math.max(0, prev.photoCount - 1) } : prev
    );
  }

  if (loading || !event) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-400">
        Loading event...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <header className="bg-white/90 backdrop-blur-md border-b border-stone-200/80 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/admin"
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-serif text-xl text-zinc-900 leading-tight">
                {event.name}
              </h1>
              <p className="text-xs text-zinc-500 tabular-nums">
                {event.clientName} &bull; {event.photoCount} photos &bull; Limit {event.selectionLimit}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to={`/admin/events/${event.id}/selections`}
              className="px-3.5 py-1.5 border border-stone-200 bg-white rounded-full text-xs font-medium text-zinc-700 hover:border-zinc-400 transition-colors"
            >
              Selections ({event.selectionCount})
            </Link>
            <Link
              to={`/g/${event.slug}`}
              target="_blank"
              className="text-xs text-zinc-600 bg-stone-100 hover:bg-stone-200 px-3 py-1.5 rounded-full transition-colors"
            >
              Preview Gallery
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <BulkUploader
          eventId={event.id}
          folders={event.folders}
          selectedFolderId={activeFolderId}
          onFolderChange={setActiveFolderId}
          onUploadComplete={() => {
            void loadPhotos(activeFolderId);
            void loadEvent();
          }}
        />

        {/* Ceremony Folder Tabs + Photo Grid */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setActiveFolderId(null)}
                className={`px-3 py-1.5 text-xs rounded-full border transition-colors cursor-pointer ${
                  activeFolderId === null
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                }`}
              >
                All Photos
              </button>
              {event.folders.map((folder) => (
                <button
                  key={folder.id}
                  onClick={() => setActiveFolderId(folder.id)}
                  className={`px-3 py-1.5 text-xs rounded-full border transition-colors cursor-pointer ${
                    activeFolderId === folder.id
                      ? "bg-stone-900 text-white border-stone-900"
                      : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                  }`}
                >
                  {folder.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New ceremony..."
                className="text-xs px-2.5 py-1.5 border border-stone-200 rounded bg-white focus:outline-none focus:border-stone-700"
              />
              <button
                type="button"
                onClick={handleAddFolder}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-stone-200 rounded text-xs text-stone-700 hover:border-stone-400 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {photos.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-lg py-16 text-center text-sm text-stone-400">
              No photos in this folder yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="group relative bg-stone-100 border border-stone-200 rounded overflow-hidden"
                >
                  <div className="aspect-[4/3] relative overflow-hidden">
                    <BlurHashCanvas
                      hash={photo.blurhash}
                      width={photo.width}
                      height={photo.height}
                    />
                    {MEDIA_BASE && (
                      <img
                        src={`${MEDIA_BASE}/${photo.thumbKey}`}
                        alt={photo.originalFilename}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(photo.id)}
                      title="Delete photo"
                      className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1.5 bg-stone-900/75 text-white rounded hover:bg-red-600 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-2.5 py-1.5 bg-white text-[11px] text-stone-600 truncate">
                    {photo.originalFilename}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

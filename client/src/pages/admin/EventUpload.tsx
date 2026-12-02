import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { decode } from "blurhash";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  QrCode,
  Sparkles,
  Trash2,
} from "lucide-react";
import QrCardModal from "../../components/admin/QrCardModal";
import {
  apiFetch,
  ApiError,
  MEDIA_BASE,
  type EventItem,
  type PhotoItem,
} from "../../lib/api";
import BulkUploader from "../../components/admin/BulkUploader";

function BlurHashCanvas({
  hash,
  width,
  height,
}: {
  hash: string;
  width: number;
  height: number;
}) {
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
  const [addingFolder, setAddingFolder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showQrModal, setShowQrModal] = useState(false);
  const [faceIndexing, setFaceIndexing] = useState<{
    running: boolean;
    done: number;
    total: number;
    facesFound: number;
  } | null>(null);

  async function handleIndexFaces() {
    if (!id || photos.length === 0 || faceIndexing?.running) return;
    setFaceIndexing({ running: true, done: 0, total: photos.length, facesFound: 0 });
    try {
      const res = await apiFetch<{ indexedPhotos: number; indexedFaces: number }>(
        `/admin/events/${id}/index-faces`,
        { method: "POST" }
      );
      setFaceIndexing({
        running: false,
        done: res.indexedPhotos,
        total: photos.length,
        facesFound: res.indexedFaces,
      });
    } catch {
      setFaceIndexing({
        running: false,
        done: 0,
        total: photos.length,
        facesFound: 0,
      });
    }
  }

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
    if (!id || !newFolderName.trim() || addingFolder) return;
    setAddingFolder(true);
    try {
      await apiFetch(`/admin/events/${id}/folders`, {
        method: "POST",
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setNewFolderName("");
      await loadEvent();
    } finally {
      setAddingFolder(false);
    }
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
      <div className="min-h-screen bg-alabaster flex items-center justify-center text-sm text-stone">
        Loading event workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      {/* Top Studio Header */}
      <header className="bg-alabaster/90 backdrop-blur-md border-b border-hairline sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              to="/admin"
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors shrink-0"
              title="Back to Events"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-lg sm:text-xl text-ink truncate">
                  {event.name}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-mono uppercase tracking-wider bg-sage/10 text-sage border border-sage/25">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  {event.status}
                </span>
              </div>
              <p className="text-xs text-stone tabular-nums truncate">
                {event.clientName} &bull;{" "}
                <span className="text-ink font-medium">{event.photoCount}</span> photos
                &bull; Limit{" "}
                <span className="text-ink font-medium">{event.selectionLimit}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleIndexFaces()}
              disabled={Boolean(faceIndexing?.running) || photos.length === 0 || !MEDIA_BASE}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-xs font-medium text-ink disabled:opacity-40 transition-colors cursor-pointer"
              title="Scan photos in browser for guest Face Search"
            >
              <Sparkles className="w-3.5 h-3.5 text-bronze" />
              <span>
                {faceIndexing?.running
                  ? `Indexing ${faceIndexing.done}/${faceIndexing.total}...`
                  : faceIndexing
                    ? `Indexed (${faceIndexing.facesFound} faces)`
                    : "Index Faces"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-xs font-medium text-ink transition-colors cursor-pointer"
              title="Table QR Standee"
            >
              <QrCode className="w-3.5 h-3.5 text-bronze" />
              <span className="hidden sm:inline">Table QR</span>
            </button>
            <Link
              to={`/admin/events/${event.id}/selections`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-bone/60 hover:border-ink/40 rounded-sm text-xs font-medium text-ink transition-colors"
            >
              <Heart className="w-3.5 h-3.5 text-bronze" />
              <span>Selections ({event.selectionCount})</span>
            </Link>
            <Link
              to={`/g/${event.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-alabaster bg-ink hover:bg-ink/90 px-4 py-2 rounded-sm transition-colors"
            >
              <span>Preview Gallery</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Bulk Uploader Card */}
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

        {/* Ceremony Folder Tabs + Uploaded Photo Grid */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-hairline">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-all cursor-pointer ${
                  activeFolderId === null
                    ? "bg-ink text-alabaster border-ink"
                    : "bg-alabaster text-stone border-hairline hover:border-ink/40 hover:text-ink"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>All Photos</span>
              </button>
              {event.folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setActiveFolderId(folder.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-sm border transition-all cursor-pointer ${
                    activeFolderId === folder.id
                      ? "bg-ink text-alabaster border-ink"
                      : "bg-alabaster text-stone border-hairline hover:border-ink/40 hover:text-ink"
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
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddFolder();
                  }
                }}
                placeholder="New ceremony..."
                className="text-xs px-3 py-1.5 border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/60 focus:outline-none focus:border-ink transition-colors"
              />
              <button
                type="button"
                onClick={handleAddFolder}
                disabled={addingFolder || !newFolderName.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-bone border border-hairline rounded-sm text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40 transition-all cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-bronze" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {photos.length === 0 ? (
            <div className="bg-bone/40 border border-hairline rounded-sm py-20 px-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-sm bg-alabaster border border-hairline flex items-center justify-center mx-auto text-stone">
                <ImageIcon className="w-5 h-5" />
              </div>
              <p className="font-serif text-lg text-ink">No photos in this folder yet</p>
              <p className="text-xs text-stone max-w-sm mx-auto">
                Drag and drop JPEG, PNG, or WebP files above to start processing.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="group relative bg-alabaster border border-hairline rounded-sm overflow-hidden hover:border-ink/35 transition-all"
                >
                  <div className="aspect-[4/3] relative overflow-hidden bg-bone">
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
                      className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1.5 bg-ink/80 backdrop-blur text-alabaster rounded-sm hover:bg-red-700 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-3 py-2 bg-alabaster border-t border-hairline flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-stone truncate">
                      {photo.originalFilename}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {showQrModal && (
        <QrCardModal
          eventName={event.name}
          clientName={event.clientName}
          slug={event.slug}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </div>
  );
}

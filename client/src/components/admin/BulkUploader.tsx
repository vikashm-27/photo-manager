import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  Upload,
  Pause,
  Play,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  FolderUp,
  ImagePlus,
  Cpu,
  X,
} from "lucide-react";
import heic2any from "heic2any";
import { apiFetch, type FolderItem, type PresignItemResponse } from "../../lib/api";
import type { WorkerFailure, WorkerSuccess } from "../../workers/imageProcessor.worker";

interface BulkUploaderProps {
  eventId: string;
  folders: FolderItem[];
  selectedFolderId: string | null;
  onFolderChange: (folderId: string | null) => void;
  onUploadComplete: () => void;
}

interface QueuedFile {
  clientId: string;
  file: File;
  folderId: string | null;
  status: "pending" | "processing" | "uploading" | "done" | "duplicate" | "failed";
  error?: string;
}

const WORKER_POOL_SIZE =
  typeof navigator !== "undefined"
    ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory &&
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory! <= 4
      ? 2
      : Math.min(4, Math.max(2, Math.floor((navigator.hardwareConcurrency || 4) / 2)))
    : 2;
const UPLOAD_CONCURRENCY = 5;
const PRESIGN_BATCH_SIZE = 5;
const MAX_RETRIES = 3;

export default function BulkUploader({
  eventId,
  folders,
  selectedFolderId,
  onFolderChange,
  onUploadComplete,
}: BulkUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [ignoredCount, setIgnoredCount] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [autoMapSubfolders, setAutoMapSubfolders] = useState(true);
  const [showFileQueue, setShowFileQueue] = useState(false);

  const pausedRef = useRef(false);
  const runningRef = useRef(false);
  const cancelledRef = useRef(false);
  const queueRef = useRef<QueuedFile[]>([]);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    if (!isRunning) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isRunning]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  function updateItem(clientId: string, patch: Partial<QueuedFile>) {
    const next = queueRef.current.map((item) =>
      item.clientId === clientId ? { ...item, ...patch } : item
    );
    queueRef.current = next;
    setQueue(next);
  }

  async function enqueueFiles(
    fileList: FileList | File[],
    subfolderHints?: Map<File, string>
  ) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const newWarnings: string[] = [];
    const accepted: QueuedFile[] = [];
    let ignored = 0;

    const folderMap = new Map<string, string>();
    for (const f of folders) {
      folderMap.set(f.name.trim().toLowerCase(), f.id);
    }

    async function resolveFolderId(file: File): Promise<string | null> {
      if (!autoMapSubfolders || selectedFolderId !== null) {
        return selectedFolderId;
      }
      const relPath =
        subfolderHints?.get(file) ||
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        "";
      const parts = relPath.split("/").filter(Boolean);
      const parentName = parts.length >= 2 ? parts[parts.length - 2].trim() : "";
      if (!parentName) return selectedFolderId;

      const key = parentName.toLowerCase();
      const existingId = folderMap.get(key);
      if (existingId) return existingId;

      try {
        const res = await apiFetch<{ folder: FolderItem }>(
          `/admin/events/${eventId}/folders`,
          {
            method: "POST",
            body: JSON.stringify({ name: parentName }),
          }
        );
        folderMap.set(key, res.folder.id);
        return res.folder.id;
      } catch {
        return selectedFolderId;
      }
    }

    for (const file of files) {
      if (
        file.size === 0 ||
        file.name.startsWith("._") ||
        file.name.startsWith(".") ||
        /^(thumbs\.db|desktop\.ini)$/i.test(file.name)
      ) {
        ignored++;
        continue;
      }
      if (/\.(cr2|cr3|nef|arw|dng|raf|orf)$/i.test(file.name)) {
        newWarnings.push(
          `${file.name}: Camera RAW files are not supported—please export JPEGs for proofing.`
        );
        continue;
      }
      if (/\.(heic|heif)$/i.test(file.name)) {
        newWarnings.push(
          `${file.name}: HEIC/HEIF photos are skipped on this browser to prevent upload freezes—export as JPG/WebP.`
        );
        continue;
      }

      if (!/\.(jpe?g|png|webp|avif|bmp|gif)$/i.test(file.name)) {
        newWarnings.push(`${file.name}: Unsupported file format.`);
        continue;
      }
      const resolvedFolderId = await resolveFolderId(file);
      accepted.push({
        clientId: crypto.randomUUID(),
        file,
        folderId: resolvedFolderId,
        status: "pending",
      });
    }

    if (ignored > 0) {
      setIgnoredCount((prev) => prev + ignored);
    }

    if (newWarnings.length > 0) {
      setWarnings((prev) => [...newWarnings.slice(0, 10), ...prev].slice(0, 20));
    }

    if (accepted.length > 0) {
      const nextQueue = [...queueRef.current, ...accepted];
      queueRef.current = nextQueue;
      setQueue(nextQueue);
      if (!runningRef.current) {
        void processQueue();
      }
    }
  }

  async function putWithRetry(url: string, buffer: ArrayBuffer, contentType: string) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=31536000, immutable",
        },
        body: buffer,
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = new Error(`R2 upload failed (${res.status})`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function processQueue() {
    if (runningRef.current) return;
    runningRef.current = true;
    setIsRunning(true);
    setStartedAt(Date.now());

    const workers = Array.from({ length: WORKER_POOL_SIZE }, () => {
      const worker = new Worker(
        new URL("../../workers/imageProcessor.worker.ts", import.meta.url),
        { type: "module" }
      );
      return worker;
    });

    async function prepareFile(item: QueuedFile): Promise<File> {
      if (/\.(heic|heif)$/i.test(item.file.name)) {
        try {
          const converted = await heic2any({
            blob: item.file,
            toType: "image/jpeg",
            quality: 0.88,
          });
          const blob = Array.isArray(converted) ? converted[0] : converted;
          return new File([blob], item.file.name, {
            type: "image/jpeg",
            lastModified: item.file.lastModified,
          });
        } catch {
          return item.file;
        }
      }
      return item.file;
    }

    let workerIndex = 0;

    async function runInWorker(item: QueuedFile): Promise<WorkerSuccess> {
      const fileToSend = await prepareFile(item);
      return new Promise((resolve, reject) => {
        const w = workers[workerIndex % workers.length];
        workerIndex++;

        const cleanup = () => {
          w.removeEventListener("message", onMessage);
          w.removeEventListener("error", onError);
          w.removeEventListener("messageerror", onMessageError);
        };

        const onMessage = (ev: MessageEvent<WorkerSuccess | WorkerFailure>) => {
          if (ev.data.id !== item.clientId) return;
          cleanup();
          if (ev.data.ok) {
            resolve(ev.data);
          } else {
            reject(new Error(ev.data.error));
          }
        };

        const onError = (ev: ErrorEvent) => {
          cleanup();
          reject(new Error(ev.message || "Image worker crashed"));
        };

        const onMessageError = () => {
          cleanup();
          reject(new Error("Image worker message serialization failed"));
        };

        w.addEventListener("message", onMessage);
        w.addEventListener("error", onError);
        w.addEventListener("messageerror", onMessageError);
        w.postMessage({ id: item.clientId, file: fileToSend });
      });
    }

    let anyConfirmed = false;
    try {
      type PreparedBatch = {
        batchFolderId: string | null;
        readyToPresign: Array<{ item: QueuedFile; res: WorkerSuccess }>;
      };

      async function prepareNextBatch(): Promise<PreparedBatch | null> {
        while (pausedRef.current) {
          await new Promise((r) => setTimeout(r, 400));
        }

        const pendingBatch = queueRef.current
          .filter((item) => item.status === "pending")
          .slice(0, PRESIGN_BATCH_SIZE);

        if (pendingBatch.length === 0) return null;

        const batchFolderId = pendingBatch[0].folderId;
        const sameFolderBatch = pendingBatch.filter((i) => i.folderId === batchFolderId);

        for (const item of sameFolderBatch) {
          updateItem(item.clientId, { status: "processing" });
        }

        const processedResults = await Promise.allSettled(
          sameFolderBatch.map(async (item) => {
            const res = await runInWorker(item);
            return { item, res };
          })
        );

        const readyToPresign: Array<{ item: QueuedFile; res: WorkerSuccess }> = [];
        for (let i = 0; i < processedResults.length; i++) {
          const outcome = processedResults[i];
          const item = sameFolderBatch[i];
          if (outcome.status === "fulfilled") {
            readyToPresign.push(outcome.value);
          } else {
            updateItem(item.clientId, {
              status: "failed",
              error: outcome.reason instanceof Error ? outcome.reason.message : "Resize failed",
            });
          }
        }

        return { batchFolderId, readyToPresign };
      }

      while (true) {
        let currentBatch = await prepareNextBatch();
        if (!currentBatch) break;

        while (currentBatch) {
          const nextBatchPromise = prepareNextBatch();
          const { batchFolderId, readyToPresign } = currentBatch;

          if (readyToPresign.length > 0) {
            let cursor = 0;
            const confirmedClientIds: string[] = [];
            const confirmedBatch: Array<{
              id: string;
              folderId: string | null;
              originalFilename: string;
              thumbKey: string;
              previewKey: string;
              width: number;
              height: number;
              blurhash: string;
              fileSizeBytes: number;
              lastModifiedMs: number;
            }> = [];

            let presignMap = new Map<string, PresignItemResponse>();
            let presignOk = true;
            try {
              const presignRes = await apiFetch<{ items: PresignItemResponse[] }>(
                `/admin/events/${eventId}/uploads/presign`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    folderId: batchFolderId,
                    files: readyToPresign.map(({ item, res }) => ({
                      clientId: item.clientId,
                      filename: item.file.name,
                      fileSizeBytes: res.thumbBuffer.byteLength + res.previewBuffer.byteLength,
                      lastModifiedMs: item.file.lastModified,
                      contentType: res.contentType,
                    })),
                  }),
                }
              );
              presignMap = new Map(presignRes.items.map((p) => [p.clientId, p]));
            } catch (err) {
              presignOk = false;
              const msg = err instanceof Error ? err.message : "Presign failed";
              for (const { item } of readyToPresign) {
                updateItem(item.clientId, { status: "failed", error: msg });
              }
            }

            if (presignOk) {
              async function uploadSlot() {
                while (cursor < readyToPresign.length) {
                  if (pausedRef.current) {
                    await new Promise((r) => setTimeout(r, 400));
                    continue;
                  }

                  const idx = cursor++;
                  const { item, res } = readyToPresign[idx];
                  let presign = presignMap.get(item.clientId);

                  if (!presign) {
                    updateItem(item.clientId, { status: "failed", error: "Missing presign data" });
                    continue;
                  }
                  if (presign.duplicate) {
                    updateItem(item.clientId, { status: "duplicate" });
                    continue;
                  }

                  updateItem(item.clientId, { status: "uploading" });

                  let succeeded = false;
                  let lastErr = "";

                  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                    try {
                      // On retry (attempt > 1), always fetch fresh pre-signed URLs in case old ones expired
                      if (attempt > 1) {
                        const fresh = await apiFetch<{ items: PresignItemResponse[] }>(
                          `/admin/events/${eventId}/uploads/presign`,
                          {
                            method: "POST",
                            body: JSON.stringify({
                              folderId: batchFolderId,
                              files: [
                                {
                                  clientId: item.clientId,
                                  filename: item.file.name,
                                  fileSizeBytes: res.thumbBuffer.byteLength + res.previewBuffer.byteLength,
                                  lastModifiedMs: item.file.lastModified,
                                  contentType: res.contentType,
                                },
                              ],
                            }),
                          }
                        );
                        presign = fresh.items[0];
                        if (presign?.duplicate) {
                          updateItem(item.clientId, { status: "duplicate" });
                          succeeded = true;
                          break;
                        }
                      }

                      await Promise.all([
                        putWithRetry(presign!.thumbUploadUrl!, res.thumbBuffer, res.contentType),
                        putWithRetry(presign!.previewUploadUrl!, res.previewBuffer, res.contentType),
                      ]);

                      confirmedClientIds.push(item.clientId);
                      confirmedBatch.push({
                        id: presign!.photoId!,
                        folderId: batchFolderId,
                        originalFilename: item.file.name,
                        thumbKey: presign!.thumbKey!,
                        previewKey: presign!.previewKey!,
                        width: res.width,
                        height: res.height,
                        blurhash: res.blurhash,
                        fileSizeBytes: res.thumbBuffer.byteLength + res.previewBuffer.byteLength,
                        lastModifiedMs: item.file.lastModified,
                      });

                      succeeded = true;
                      break;
                    } catch (err) {
                      lastErr = err instanceof Error ? err.message : "Upload failed";
                      const status = (err as { status?: number })?.status;
                      if (attempt < MAX_RETRIES) {
                        const backoffMs = status === 403 ? 300 : 1000 * Math.pow(2, attempt - 1);
                        await new Promise((r) => setTimeout(r, backoffMs));
                      }
                    }
                  }

                  if (!succeeded) {
                    updateItem(item.clientId, { status: "failed", error: lastErr });
                  }
                }
              }

              await Promise.all(
                Array.from({ length: Math.min(UPLOAD_CONCURRENCY, readyToPresign.length) }, () =>
                  uploadSlot()
                )
              );

              if (confirmedBatch.length > 0) {
                try {
                  await apiFetch(`/admin/events/${eventId}/uploads/confirm`, {
                    method: "POST",
                    body: JSON.stringify({ photos: confirmedBatch }),
                  });
                  for (const cid of confirmedClientIds) {
                    updateItem(cid, { status: "done" });
                  }
                  anyConfirmed = true;
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Failed to save batch";
                  for (const cid of confirmedClientIds) {
                    updateItem(cid, { status: "failed", error: msg });
                  }
                }
              }
            }
          }

          currentBatch = await nextBatchPromise;
        }
      }
    } finally {
      for (const w of workers) w.terminate();
      runningRef.current = false;
      setIsRunning(false);
      if (anyConfirmed) {
        onUploadComplete();
      }
    }
  }

  function handleRetryFailed() {
    const next = queueRef.current.map((item) =>
      item.status === "failed" ? { ...item, status: "pending" as const, error: undefined } : item
    );
    queueRef.current = next;
    setQueue(next);
    if (!runningRef.current) {
      void processQueue();
    }
  }

  async function scanFilesFromDataTransfer(
    dataTransfer: DataTransfer
  ): Promise<{ files: File[]; subfolderHints: Map<File, string> }> {
    const subfolderHints = new Map<File, string>();
    const items = dataTransfer.items;
    if (!items || items.length === 0) {
      return { files: Array.from(dataTransfer.files || []), subfolderHints };
    }

    const files: File[] = [];

    async function traverseEntry(entry: any): Promise<void> {
      if (!entry) return;
      if (entry.isFile) {
        try {
          const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
          if (typeof entry.fullPath === "string") {
            subfolderHints.set(file, entry.fullPath);
          }
          files.push(file);
        } catch {
          // Ignore unreadable entries
        }
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        let batch: any[] = [];
        do {
          batch = await new Promise<any[]>((resolve) =>
            reader.readEntries(resolve, () => resolve([]))
          );
          for (const sub of batch) {
            await traverseEntry(sub);
          }
        } while (batch.length > 0);
      }
    }

    const entries: any[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (typeof item.webkitGetAsEntry === "function") {
        const entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      }
    }

    if (entries.length > 0) {
      for (const entry of entries) {
        await traverseEntry(entry);
      }
      return { files, subfolderHints };
    }

    return { files: Array.from(dataTransfer.files || []), subfolderHints };
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const { files, subfolderHints } = await scanFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) {
      void enqueueFiles(files, subfolderHints);
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) {
      void enqueueFiles(e.target.files);
      e.target.value = "";
    }
  }

  const total = queue.length;
  const doneCount = queue.filter((i) => i.status === "done").length;
  const dupCount = queue.filter((i) => i.status === "duplicate").length;
  const failedCount = queue.filter((i) => i.status === "failed").length;
  const completedCount = doneCount + dupCount;
  const progressPct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  let etaText = "";
  if (isRunning && startedAt && completedCount > 0 && completedCount < total) {
    const elapsedSec = (Date.now() - startedAt) / 1000;
    const rate = completedCount / Math.max(elapsedSec, 1);
    const remainingSec = Math.round((total - completedCount) / Math.max(rate, 0.01));
    etaText = remainingSec > 60
      ? `~${Math.ceil(remainingSec / 60)} min left`
      : `~${remainingSec}s left`;
  }

  function handleCancelQueue() {
    cancelledRef.current = true;
    pausedRef.current = false;
    runningRef.current = false;
    setIsPaused(false);
    setIsRunning(false);
    setStartedAt(null);
    queueRef.current = [];
    setQueue([]);
    setShowFileQueue(false);
  }

  return (
    <div className="bg-bone/50 border border-hairline rounded-sm p-6 sm:p-7 space-y-6">
      {/* Header & Ceremony Folder Target */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-xl tracking-tight text-ink">Upload Photos</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-[10px] font-mono bg-alabaster text-bronze border border-hairline">
              <Cpu className="w-3 h-3" />
              400px + 2560px WebP
            </span>
          </div>
          <p className="text-xs text-stone">
            Resized locally in your browser before upload &mdash; keep this tab open.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedFolderId === null && (
            <label className="inline-flex items-center gap-1.5 text-[11px] text-stone cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoMapSubfolders}
                onChange={(e) => setAutoMapSubfolders(e.target.checked)}
                disabled={isRunning}
                className="rounded-sm border-hairline bg-alabaster accent-bronze"
              />
              <span>Auto-map subfolders to ceremonies</span>
            </label>
          )}
          <div className="flex items-center gap-2">
            <label className="text-xs text-stone">Target Ceremony:</label>
            <select
              value={selectedFolderId ?? ""}
              onChange={(e) => onFolderChange(e.target.value || null)}
              disabled={isRunning}
              className="text-xs border border-hairline rounded-sm px-3 py-2 bg-alabaster text-ink focus:outline-none focus:border-ink disabled:opacity-50 transition-colors"
            >
              <option value="">All / Auto-map</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border border-dashed rounded-sm py-10 px-6 text-center cursor-pointer transition-all ${
          dragActive
            ? "border-bronze bg-bronze/5"
            : "border-hairline bg-alabaster/70 hover:border-ink/40 hover:bg-alabaster"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp"
          onChange={handleFileInput}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...({ webkitdirectory: "" } as Record<string, string>)}
          onChange={handleFileInput}
          className="hidden"
        />

        <div className="w-11 h-11 rounded-sm bg-bone border border-hairline flex items-center justify-center mx-auto mb-4 text-bronze">
          <Upload className="w-5 h-5" strokeWidth={1.75} />
        </div>

        <p className="font-serif text-lg text-ink">
          Drop JPEG, PNG, or WebP photos or folders here
        </p>
        <p className="text-xs text-stone mt-1.5 max-w-lg mx-auto">
          Original filenames are preserved verbatim for one-click album editor export. Camera RAW files are rejected.
        </p>

        {/* Action Buttons inside Dropzone */}
        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-ink text-alabaster text-xs font-medium hover:bg-ink/90 transition-colors cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Select Files</span>
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-bone border border-hairline text-ink text-xs font-medium hover:border-ink/40 transition-colors cursor-pointer"
          >
            <FolderUp className="w-3.5 h-3.5 text-bronze" />
            <span>Select Entire Folder</span>
          </button>
        </div>

        {/* Supported Format Badges */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono text-stone">
          <span className="px-2.5 py-0.5 rounded-sm bg-bone/70 border border-hairline">
            .JPG / .JPEG
          </span>
          <span className="px-2.5 py-0.5 rounded-sm bg-bone/70 border border-hairline">
            .PNG
          </span>
          <span className="px-2.5 py-0.5 rounded-sm bg-bone/70 border border-hairline">
            .WEBP
          </span>
        </div>
      </div>

      {/* Skipped / Warning Banner */}
      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-sm p-4 text-xs text-amber-900 space-y-1.5 relative">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold flex items-center gap-1.5 text-amber-800">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Skipped files ({warnings.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setWarnings([])}
              className="text-amber-700 hover:text-amber-950 cursor-pointer"
              title="Dismiss warnings"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {warnings.slice(0, 5).map((w, i) => (
            <div key={i} className="text-amber-800 font-mono text-[11px]">
              {w}
            </div>
          ))}
        </div>
      )}

      {/* Live Pipeline Progress */}
      {total > 0 && (
        <div className="bg-alabaster border border-hairline rounded-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono font-semibold text-ink tabular-nums">
                {completedCount} / {total} processed ({progressPct}%)
              </span>
              {dupCount > 0 && (
                <span className="text-stone font-mono text-[11px]">
                  {dupCount} duplicates skipped
                </span>
              )}
              {ignoredCount > 0 && (
                <span className="text-stone/80 font-mono text-[11px]">
                  Ignored {ignoredCount} hidden system files
                </span>
              )}
              {failedCount > 0 && (
                <span className="text-red-700 font-mono text-[11px]">
                  {failedCount} failed
                </span>
              )}
              {etaText && (
                <span className="text-bronze font-mono text-[11px]">{etaText}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isRunning && (
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-hairline bg-bone rounded-sm text-xs text-ink hover:border-ink/40 cursor-pointer"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-3 h-3 text-sage" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3 text-bronze" /> Pause
                    </>
                  )}
                </button>
              )}
              {(isRunning || total > 0) && (
                <button
                  type="button"
                  onClick={handleCancelQueue}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-200 bg-red-50 rounded-sm text-xs text-red-700 hover:bg-red-100 cursor-pointer"
                  title={isRunning ? "Cancel remaining uploads" : "Clear upload queue"}
                >
                  <X className="w-3 h-3" /> {isRunning ? "Cancel" : "Clear"}
                </button>
              )}
              {failedCount > 0 && !isRunning && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ink text-alabaster rounded-sm text-xs font-medium hover:bg-ink/90 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Retry Failed
                </button>
              )}
              {!isRunning && failedCount === 0 && completedCount === total && (
                <span className="inline-flex items-center gap-1.5 text-sage font-medium">
                  <CheckCircle2 className="w-4 h-4" /> Complete
                </span>
              )}
            </div>
          </div>

          <div className="w-full h-1.5 bg-bone rounded-sm overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                !isRunning && failedCount === 0 && completedCount === total
                  ? "bg-sage"
                  : "bg-bronze"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowFileQueue((q) => !q)}
              className="text-[11px] font-medium text-stone hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              {showFileQueue ? "Hide file queue" : `View file queue (${total})`}
            </button>
          </div>

          {showFileQueue && (
            <div className="max-h-60 overflow-y-auto border border-hairline rounded-sm divide-y divide-hairline bg-bone/30">
              {queue.slice(0, 100).map((item) => {
                const sizeKb = Math.round(item.file.size / 1024);
                const sizeLabel =
                  sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
                const statusBadge =
                  item.status === "done"
                    ? "bg-sage/10 text-sage border-sage/25"
                    : item.status === "failed"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : item.status === "uploading" || item.status === "processing"
                        ? "bg-bronze/10 text-bronze border-bronze/25"
                        : "bg-bone text-stone border-hairline";
                const statusText =
                  item.status === "processing"
                    ? "Resizing WebP"
                    : item.status === "uploading"
                      ? "Uploading"
                      : item.status === "done"
                        ? "Complete"
                        : item.status === "duplicate"
                          ? "Duplicate"
                          : item.status === "failed"
                            ? "Failed"
                            : "Queued";
                return (
                  <div
                    key={item.clientId}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[11px] text-ink truncate">
                        {item.file.name}
                      </div>
                      {item.error && (
                        <div className="text-[10px] text-red-700 truncate">
                          {item.error}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-stone shrink-0 tabular-nums">
                      {sizeLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-medium rounded-sm border shrink-0 ${statusBadge}`}
                    >
                      {statusText}
                    </span>
                  </div>
                );
              })}
              {queue.length > 100 && (
                <div className="px-3 py-2 text-[11px] text-stone text-center">
                  Showing first 100 of {queue.length} queued files
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Upload, Pause, Play, RotateCcw, AlertTriangle, CheckCircle2 } from "lucide-react";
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
    ? Math.min(8, Math.max(4, navigator.hardwareConcurrency || 4))
    : 4;
const UPLOAD_CONCURRENCY = 10;
const PRESIGN_BATCH_SIZE = 50;
const MAX_RETRIES = 3;

export default function BulkUploader({
  eventId,
  folders,
  selectedFolderId,
  onFolderChange,
  onUploadComplete,
}: BulkUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  const pausedRef = useRef(false);
  const runningRef = useRef(false);
  const queueRef = useRef<QueuedFile[]>([]);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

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

  function enqueueFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const newWarnings: string[] = [];
    const accepted: QueuedFile[] = [];

    for (const file of files) {
      if (!/\.(jpe?g|png|webp|heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2|sr2|pef)$/i.test(file.name)) {
        newWarnings.push(`${file.name}: Unsupported file format.`);
        continue;
      }
      accepted.push({
        clientId: crypto.randomUUID(),
        file,
        folderId: selectedFolderId,
        status: "pending",
      });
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
        throw new Error(`R2 upload failed (${res.status})`);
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
                      fileSizeBytes: item.file.size,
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
                                  fileSizeBytes: item.file.size,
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
                        fileSizeBytes: item.file.size,
                        lastModifiedMs: item.file.lastModified,
                      });

                      succeeded = true;
                      break;
                    } catch (err) {
                      lastErr = err instanceof Error ? err.message : "Upload failed";
                      if (attempt < MAX_RETRIES) {
                        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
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
                  onUploadComplete();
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

  async function scanFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
    const items = dataTransfer.items;
    if (!items || items.length === 0) {
      return Array.from(dataTransfer.files || []);
    }

    const files: File[] = [];

    async function traverseEntry(entry: any): Promise<void> {
      if (!entry) return;
      if (entry.isFile) {
        try {
          const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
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
      return files;
    }

    return Array.from(dataTransfer.files || []);
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const files = await scanFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) {
      enqueueFiles(files);
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) {
      enqueueFiles(e.target.files);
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

  return (
    <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg text-stone-900">Upload Photos</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Resized locally in your browser to 400px + 2560px WebP before upload. Keep this tab open.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-stone-500">Ceremony Folder:</label>
          <select
            value={selectedFolderId ?? ""}
            onChange={(e) => onFolderChange(e.target.value || null)}
            disabled={isRunning}
            className="text-xs border border-stone-200 rounded px-2.5 py-1.5 bg-white text-stone-800 focus:outline-none focus:border-stone-700"
          >
            <option value="">All / Unassigned</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg py-10 px-6 text-center cursor-pointer transition-colors ${
          dragActive
            ? "border-stone-800 bg-stone-50"
            : "border-stone-200 hover:border-stone-400"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2,.pef"
          onChange={handleFileInput}
          className="hidden"
        />
        <Upload className="w-6 h-6 text-stone-400 mx-auto mb-2.5" strokeWidth={1.5} />
        <p className="text-sm text-stone-800 font-medium">
          Drop photos, iPhone HEIC, or RAW files here
        </p>
        <p className="text-xs text-stone-400 mt-1">
          Supports JPEG, PNG, WebP, iPhone (HEIC/HEIF, ProRAW DNG), and Camera RAW (Sony, Canon, Nikon)
        </p>
      </div>

      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded p-3 text-xs text-amber-800 space-y-1">
          <div className="font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Skipped files
          </div>
          {warnings.slice(0, 5).map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <div className="flex items-center gap-3">
              <span className="font-medium text-stone-900 tabular-nums">
                {completedCount} / {total} processed
              </span>
              {dupCount > 0 && (
                <span className="text-stone-500">({dupCount} duplicates skipped)</span>
              )}
              {failedCount > 0 && (
                <span className="text-red-600">{failedCount} failed</span>
              )}
              {etaText && <span className="text-stone-400">{etaText}</span>}
            </div>

            <div className="flex items-center gap-2">
              {isRunning && (
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="inline-flex items-center gap-1 px-3 py-1 border border-stone-200 rounded text-xs text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-3 h-3" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3" /> Pause
                    </>
                  )}
                </button>
              )}
              {failedCount > 0 && !isRunning && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-stone-900 text-white rounded text-xs hover:bg-stone-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Retry Failed
                </button>
              )}
              {!isRunning && failedCount === 0 && completedCount === total && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                </span>
              )}
            </div>
          </div>

          <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-stone-900 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

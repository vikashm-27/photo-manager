import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, QrCode, X } from "lucide-react";

interface QrCardModalProps {
  eventName: string;
  clientName: string;
  slug: string;
  onClose: () => void;
}

export default function QrCardModal({
  eventName,
  clientName,
  slug,
  onClose,
}: QrCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState("Scan to view & select your event photos");
  const galleryUrl = `${window.location.origin}/g/${slug}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    void QRCode.toCanvas(canvas, galleryUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#18181b",
        light: "#ffffff",
      },
    });
  }, [galleryUrl]);

  async function handleDownloadPng() {
    const out = document.createElement("canvas");
    out.width = 900;
    out.height = 1200;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    // Editorial Warm Alabaster standee card
    ctx.fillStyle = "#faf9f6";
    ctx.fillRect(0, 0, out.width, out.height);

    // Inner hairline frame
    ctx.strokeStyle = "#e4e2dc";
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, out.width - 88, out.height - 88);

    // Event title
    ctx.fillStyle = "#18181b";
    ctx.textAlign = "center";
    ctx.font = "600 46px Georgia, serif";
    ctx.fillText(eventName, out.width / 2, 180, out.width - 140);

    // Client subtitle
    ctx.fillStyle = "#71717a";
    ctx.font = "26px sans-serif";
    ctx.fillText(clientName, out.width / 2, 232, out.width - 140);

    // Crisp white QR container with hairline border
    const qrCanvas = document.createElement("canvas");
    await QRCode.toCanvas(qrCanvas, galleryUrl, {
      width: 480,
      margin: 3,
      color: { dark: "#18181b", light: "#ffffff" },
    });

    const qrX = (out.width - 520) / 2;
    const qrY = 320;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#e4e2dc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(qrX, qrY, 520, 520, 8);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(qrCanvas, qrX + 20, qrY + 20, 480, 480);

    // Callout text
    ctx.fillStyle = "#18181b";
    ctx.font = "25px sans-serif";
    ctx.fillText(note, out.width / 2, 940, out.width - 140);

    // URL footer
    ctx.fillStyle = "#9a6b4c";
    ctx.font = "20px monospace";
    ctx.fillText(galleryUrl, out.width / 2, 1020, out.width - 140);

    ctx.fillStyle = "#71717a";
    ctx.font = "18px Georgia, serif";
    ctx.fillText("Praneeth Visuals — Atelier", out.width / 2, 1105);

    const link = document.createElement("a");
    link.download = `${slug}-table-qr.png`;
    link.href = out.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-alabaster border border-hairline rounded-sm w-full max-w-md p-6 shadow-2xl space-y-5 text-ink">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-sm bg-bone border border-hairline text-bronze flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg text-ink">Table QR Standee</h2>
              <p className="text-[11px] text-stone">
                Print for reception tables or share with guests
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preview Card */}
        <div className="bg-bone/60 border border-hairline rounded-sm p-6 text-center space-y-4 print:border-black print:bg-white print:text-black">
          <div>
            <h3 className="font-serif text-xl text-ink print:text-black">{eventName}</h3>
            <p className="text-xs text-stone print:text-zinc-600">{clientName}</p>
          </div>

          <div className="inline-block p-3 bg-white border border-hairline rounded-sm">
            <canvas ref={canvasRef} className="block" />
          </div>

          <p className="text-xs text-ink print:text-zinc-800">{note}</p>
          <p className="text-[10px] font-mono text-bronze break-all">{galleryUrl}</p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium">
            Standee Caption
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3.5 py-2 text-xs border border-hairline rounded-sm bg-alabaster text-ink focus:outline-none focus:border-ink"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-hairline bg-bone/60 rounded-sm text-xs font-medium text-ink hover:border-ink/40 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-ink text-alabaster rounded-sm text-xs font-medium hover:bg-ink/90 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Standee PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}

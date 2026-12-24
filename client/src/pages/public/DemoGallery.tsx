import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Heart, Moon, Sparkles, Sun, X } from "lucide-react";
import { useTheme } from "../../lib/theme";

interface DemoPhoto {
  id: string;
  src: string;
  filename: string;
  folder: "Haldi" | "Sangeet" | "Wedding" | "Reception";
  aspect: string;
}

const DEMO_PHOTOS: DemoPhoto[] = [
  { id: "d1", src: "/demo-bridal.jpg", filename: "DSC04102.JPG", folder: "Wedding", aspect: "aspect-[4/5]" },
  { id: "d2", src: "/demo-haldi.jpg", filename: "DSC03814.JPG", folder: "Haldi", aspect: "aspect-[3/2]" },
  { id: "d3", src: "/demo-sangeet.jpg", filename: "DSC04011.JPG", folder: "Sangeet", aspect: "aspect-[3/2]" },
  { id: "d4", src: "/demo-mandap.jpg", filename: "DSC04288.JPG", folder: "Wedding", aspect: "aspect-[4/3]" },
  { id: "d5", src: "/demo-reception.jpg", filename: "DSC04610.JPG", folder: "Reception", aspect: "aspect-[3/2]" },
  { id: "d6", src: "/images/hero-wedding.jpg", filename: "DSC04195.JPG", folder: "Wedding", aspect: "aspect-[4/5]" },
  { id: "d7", src: "/studio-portrait.jpg", filename: "DSC04501.JPG", folder: "Reception", aspect: "aspect-[4/5]" },
  { id: "d8", src: "/wedding-edit-cover.jpg", filename: "DSC04320.JPG", folder: "Sangeet", aspect: "aspect-[3/2]" },
];

const FOLDERS = ["All", "Haldi", "Sangeet", "Wedding", "Reception"] as const;
const DEMO_LIMIT = 5;

export default function DemoGallery() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const [folder, setFolder] = useState<(typeof FOLDERS)[number]>("All");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(["d1", "d4"]));
  const [lightbox, setLightbox] = useState<DemoPhoto | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const visible = useMemo(
    () => (folder === "All" ? DEMO_PHOTOS : DEMO_PHOTOS.filter((p) => p.folder === folder)),
    [folder]
  );

  function showMsg(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  }

  function toggleHeart(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= DEMO_LIMIT) {
          showMsg(`Sample limit reached (${DEMO_LIMIT}/${DEMO_LIMIT}). Deselect a photo to pick another.`);
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className={`min-h-screen transition-colors ${dark ? "bg-darkroom text-paper" : "bg-alabaster text-ink"}`}>
      {/* Cover Hero */}
      <section className="relative min-h-[52vh] sm:min-h-[60vh] flex items-end overflow-hidden border-b border-hairline">
        <img
          src="/demo-mandap.jpg"
          alt="Ananya & Rohan Sample Wedding"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-darkroom/85 via-darkroom/35 to-darkroom/20" />
        <Link
          to="/"
          className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-darkroom/55 backdrop-blur-sm border border-white/20 text-paper text-xs font-medium hover:bg-darkroom/75 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Mementa
        </Link>
        <div className="relative z-10 max-w-6xl w-full mx-auto px-6 py-10 text-center text-paper">
          <p className="text-[10px] uppercase tracking-[0.26em] text-bronze-soft font-medium mb-2">
            Interactive Live Sample &middot; No Login Required
          </p>
          <h1 className="font-serif text-4xl sm:text-6xl tracking-tight leading-[1.05]">
            Ananya &amp; Rohan
          </h1>
          <p className="text-xs text-paper/80 mt-2.5">
            {DEMO_PHOTOS.length} sample photographs &middot; Select up to {DEMO_LIMIT}
          </p>
        </div>
      </section>

      {/* Sticky Toolbar */}
      <header
        className={`sticky top-0 z-20 backdrop-blur-md border-b ${
          dark ? "bg-darkroom/92 border-darkroom-hairline" : "bg-alabaster/92 border-hairline"
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {FOLDERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolder(f)}
                className={`px-3.5 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  folder === f
                    ? dark
                      ? "bg-paper text-darkroom"
                      : "bg-ink text-alabaster"
                    : dark
                      ? "bg-darkroom-elevated text-paper/70 border border-darkroom-hairline hover:text-paper"
                      : "bg-bone/60 text-stone border border-hairline hover:text-ink"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={toggleTheme}
              title={dark ? "Switch to Light Mode" : "Switch to Darkroom Mode"}
              className={`p-2 rounded-sm border transition-colors cursor-pointer ${
                dark
                  ? "bg-darkroom-elevated border-darkroom-hairline text-paper"
                  : "bg-bone/60 border-hairline text-stone hover:text-ink"
              }`}
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <Link
              to="/admin/signup"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-bronze text-paper text-xs font-medium hover:bg-bronze/90 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Create Your Studio
            </Link>
          </div>
        </div>
      </header>

      {/* Gallery Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-32">
        <div className="columns-2 md:columns-3 gap-3 space-y-3">
          {visible.map((p) => {
            const isSel = selected.has(p.id);
            return (
              <div
                key={p.id}
                onClick={() => setLightbox(p)}
                className={`group relative break-inside-avoid overflow-hidden rounded-xs cursor-pointer ${
                  isSel ? "ring-2 ring-bronze" : ""
                }`}
              >
                <img
                  src={p.src}
                  alt={p.filename}
                  className="w-full h-auto object-cover block"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleHeart(p.id);
                  }}
                  aria-label={isSel ? "Deselect photo" : "Select photo"}
                  className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    isSel
                      ? "bg-bronze text-paper"
                      : "bg-darkroom/45 backdrop-blur-sm text-paper hover:bg-darkroom/70"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isSel ? "fill-current" : ""}`} />
                </button>
                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-sm bg-darkroom/55 backdrop-blur-xs text-paper text-[10px] font-mono">
                  {p.folder}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Lightbox Preview */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-darkroom/95 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-paper hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.src}
            alt={lightbox.filename}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] object-contain rounded-xs"
          />
        </div>
      )}

      {/* Floating Selection Dock */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-md">
        <div className="bg-darkroom/95 backdrop-blur-md text-paper border border-white/15 rounded-full px-5 py-2.5 shadow-2xl flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 tabular-nums">
            <Heart className="w-4 h-4 text-bronze-soft fill-bronze-soft" />
            <strong>{selected.size}</strong>
            <span className="text-paper/60">/ {DEMO_LIMIT} sample picks</span>
          </span>
          <Link
            to="/admin/signup"
            className="px-3.5 py-1.5 rounded-full bg-bronze text-paper text-xs font-medium hover:bg-bronze/90"
          >
            Start Free
          </Link>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-sm bg-ink text-alabaster text-xs shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

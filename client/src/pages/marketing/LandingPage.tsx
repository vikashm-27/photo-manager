import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Lock,
  Moon,
  Sun,
  Terminal,
} from "lucide-react";
import { useTheme } from "../../lib/theme";

const SAMPLE_FRAMES = [
  {
    id: 1,
    src: "/studio-portrait.jpg",
    filename: "PV_0142.JPG",
    title: "Golden Hour Sandstone Portrait",
    ceremony: "Wedding",
    aspect: "aspect-[3/4]",
  },
  {
    id: 2,
    src: "/demo-haldi.jpg",
    filename: "PV_0051.JPG",
    title: "Turmeric & Marigold Blessings",
    ceremony: "Haldi",
    aspect: "aspect-[3/4]",
  },
  {
    id: 3,
    src: "/demo-sangeet.jpg",
    filename: "PV_0115.JPG",
    title: "Courtyard Sangeet First Dance",
    ceremony: "Sangeet",
    aspect: "aspect-[4/3]",
  },
  {
    id: 4,
    src: "/demo-mandap.jpg",
    filename: "PV_0218.JPG",
    title: "Jasmine Mandap Vows at Dusk",
    ceremony: "Wedding",
    aspect: "aspect-[3/4]",
  },
  {
    id: 5,
    src: "/demo-bridal.jpg",
    filename: "PV_0264.JPG",
    title: "Sunlit Bridal Veil Detail",
    ceremony: "Wedding",
    aspect: "aspect-[3/4]",
  },
  {
    id: 6,
    src: "/demo-reception.jpg",
    filename: "PV_0304.JPG",
    title: "Candlelit Courtyard Toast",
    ceremony: "Reception",
    aspect: "aspect-[4/3]",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Browser-Side WebP Engine",
    body: "Drop JPEG, PNG, or WebP folders directly in your browser. Each frame is auto-oriented via EXIF, resized to 400px + 2560px WebP, and encoded with a BlurHash placeholder before upload.",
  },
  {
    num: "02",
    title: "Private Client Proofing",
    body: "Share a password-protected gallery link or QR card. Clients browse at full aspect ratio, toggle Darkroom Mode, heart favorites up to your album limit, and leave retouching notes.",
  },
  {
    num: "03",
    title: "One-Click Album Export",
    body: "Once the client submits, download selected.txt along with a ready-to-run Windows (.bat) or macOS (.command) script that copies matching original RAW/JPEG files by filename.",
  },
];

const FAQS = [
  {
    q: "Are original full-resolution files uploaded to the cloud?",
    a: "No. Your browser generates lightweight 400px thumbnails and 2560px sRGB WebP previews before uploading to private Cloudflare R2 storage, keeping originals safely on your studio drive.",
  },
  {
    q: "Can clients download photos from the proofing gallery?",
    a: "Galleries are strictly view-only and protected by session cookies bound to the event. Clients can zoom, heart favorites, and add notes, while casual right-click and drag-save are disabled.",
  },
  {
    q: "How do I match client selections back to my Lightroom or RAW folder?",
    a: "Every photo preserves its exact original filename. After submission, export selected.txt or run the included .bat / .command script inside your studio folder to copy matching files automatically.",
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [ceremonyFilter, setCeremonyFilter] = useState<string>("All");
  const [selectedIds, setSelectedIds] = useState<number[]>([1, 4]);
  const [darkroomPreview, setDarkroomPreview] = useState(false);
  const [exportLog, setExportLog] = useState<string[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const visibleFrames =
    ceremonyFilter === "All"
      ? SAMPLE_FRAMES
      : SAMPLE_FRAMES.filter((f) => f.ceremony === ceremonyFilter);

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function simulateExport() {
    const names = SAMPLE_FRAMES.filter((f) => selectedIds.includes(f.id)).map(
      (f) => f.filename
    );
    setExportLog([
      "$ ./copy-selected.command",
      `Reading selected.txt (${names.length} entries)...`,
      ...names.map((n) => `Matched ${n.replace(/\.JPG$/, ".*")} -> Selected_Album/`),
      `Done. ${names.length} original files copied.`,
    ]);
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-40 bg-alabaster/90 backdrop-blur-md border-b border-hairline">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-baseline gap-2.5">
            <span className="font-serif text-xl tracking-tight text-ink">
              Praneeth Visuals
            </span>
            <span className="hidden sm:inline text-[11px] uppercase tracking-[0.2em] text-stone">
              Atelier
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-xs uppercase tracking-[0.14em] text-stone">
            <a href="#lookbook" className="hover:text-ink transition-colors">
              Lookbook
            </a>
            <a href="#preview" className="hover:text-ink transition-colors">
              Proofing
            </a>
            <a href="#workflow" className="hover:text-ink transition-colors">
              Workflow
            </a>
            <a href="#faq" className="hover:text-ink transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Atelier Light" : "Switch to Dark Mode"}
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-wide bg-ink text-alabaster hover:bg-ink/90 transition-colors rounded-sm"
            >
              <span>Studio Login</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Split-Editorial Hero with Overlapping Lookbook Stack */}
      <section className="max-w-6xl mx-auto px-6 pt-14 pb-20 md:pt-20 md:pb-24 border-b border-hairline">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.24em] text-bronze font-medium">
              Praneeth Visuals &middot; Client Proofing Room
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl xl:text-6xl leading-[1.06] tracking-tight text-ink">
              Curated event galleries,{" "}
              <span className="italic font-normal text-bronze">
                crafted for print &amp; memory.
              </span>
            </h1>
            <p className="text-base text-stone leading-relaxed max-w-xl">
              A quiet, private proofing atelier for wedding &amp; editorial clients.
              Browse ceremonies at true aspect ratio, shortlist album favorites, and
              deliver exact filenames straight to the editing suite.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3.5">
              <Link
                to="/login"
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium bg-ink text-alabaster hover:bg-ink/90 transition-colors rounded-sm"
              >
                <span>Enter Studio Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#preview"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium border border-hairline bg-bone/70 text-ink hover:border-ink/40 transition-colors rounded-sm"
              >
                <span>Try Live Proofing</span>
              </a>
            </div>

            <div className="pt-6 border-t border-hairline grid grid-cols-3 gap-4 text-xs">
              <div>
                <div className="font-mono text-ink font-medium">400 + 2560px</div>
                <div className="text-stone mt-0.5">Browser WebP</div>
              </div>
              <div>
                <div className="font-mono text-ink font-medium">View-Only</div>
                <div className="text-stone mt-0.5">Private R2 CDN</div>
              </div>
              <div>
                <div className="font-mono text-ink font-medium">1-Click</div>
                <div className="text-stone mt-0.5">RAW Handoff</div>
              </div>
            </div>
          </div>

          {/* Overlapping Editorial Photo Stack (21st.dev Portfolio Gallery inspired) */}
          <div className="lg:col-span-6 relative h-[400px] sm:h-[460px] flex items-center justify-center group">
            <div className="absolute left-4 sm:left-8 top-10 w-44 sm:w-52 aspect-[3/4] rounded-sm overflow-hidden border border-hairline bg-bone shadow-lg -rotate-6 transition-transform duration-500 group-hover:-rotate-9 group-hover:-translate-x-2">
              <img
                src="/demo-bridal.jpg"
                alt="Sunlit bridal veil portrait"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="absolute right-4 sm:right-8 top-12 w-44 sm:w-52 aspect-[3/4] rounded-sm overflow-hidden border border-hairline bg-bone shadow-lg rotate-6 transition-transform duration-500 group-hover:rotate-9 group-hover:translate-x-2">
              <img
                src="/demo-mandap.jpg"
                alt="Mandap vows at dusk"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="relative z-10 w-56 sm:w-64 aspect-[3/4] rounded-sm overflow-hidden border border-hairline bg-bone shadow-2xl transition-transform duration-500 group-hover:scale-[1.03]">
              <img
                src="/studio-portrait.jpg"
                alt="Praneeth Visuals golden hour couple portrait"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 via-ink/30 to-transparent p-4 text-alabaster">
                <p className="text-[10px] uppercase tracking-[0.2em] text-alabaster/75">
                  Featured Story
                </p>
                <p className="font-serif text-base">Ananya &amp; Rohan</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Lookbook Strip */}
      <section id="lookbook" className="border-b border-hairline bg-bone/40 py-10 overflow-hidden">
        <div className="max-w-6xl mx-auto px-6 mb-5 flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-[0.22em] text-stone">
            Recent Ceremonies &middot; Film Proofing Strip
          </p>
          <span className="font-mono text-[11px] text-bronze">6 Frames</span>
        </div>
        <div className="max-w-6xl mx-auto px-6 flex gap-4 overflow-x-auto pb-2">
          {SAMPLE_FRAMES.map((frame) => (
            <a
              key={frame.id}
              href="#preview"
              className="shrink-0 w-44 sm:w-48 group space-y-2"
            >
              <div className="aspect-[4/5] rounded-sm overflow-hidden border border-hairline bg-bone">
                <img
                  src={frame.src}
                  alt={frame.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-ink truncate">{frame.ceremony}</span>
                <span className="font-mono text-stone">{frame.filename}</span>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Interactive Proofing Preview */}
      <section id="preview" className="max-w-6xl mx-auto px-6 py-20 border-b border-hairline">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-stone mb-2">
              Interactive Proofing Room
            </p>
            <h2 className="font-serif text-3xl tracking-tight text-ink">
              Experience the client selection flow
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {["All", "Haldi", "Sangeet", "Wedding", "Reception"].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCeremonyFilter(tab)}
                className={`px-3.5 py-1.5 text-xs tracking-wide rounded-sm border transition-colors cursor-pointer ${
                  ceremonyFilter === tab
                    ? "bg-ink text-alabaster border-ink"
                    : "bg-transparent text-stone border-hairline hover:text-ink"
                }`}
              >
                {tab}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDarkroomPreview((d) => !d)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-wide rounded-sm border border-hairline text-stone hover:text-ink transition-colors cursor-pointer"
            >
              {darkroomPreview ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span>{darkroomPreview ? "Atelier Light" : "Darkroom"}</span>
            </button>
          </div>
        </div>

        <div
          className={`rounded-sm border transition-colors duration-200 p-6 md:p-8 ${
            darkroomPreview
              ? "bg-darkroom border-darkroom-hairline text-alabaster"
              : "bg-bone/50 border-hairline text-ink"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-current/10">
            <div>
              <h3 className="font-serif text-2xl">Ananya &amp; Rohan</h3>
              <p className="text-xs opacity-70 mt-0.5">
                Tap any photograph to heart or unheart for the album shortlist
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums px-3 py-1.5 rounded-sm border border-current/15">
                {selectedIds.length} / 20 Selected
              </span>
              <button
                type="button"
                onClick={simulateExport}
                disabled={selectedIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-sm bg-bronze text-alabaster hover:bg-bronze/90 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Preview Export</span>
              </button>
            </div>
          </div>

          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {visibleFrames.map((frame) => {
              const isSelected = selectedIds.includes(frame.id);
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => toggleSelect(frame.id)}
                  className={`group break-inside-avoid w-full text-left rounded-sm overflow-hidden border transition-all block cursor-pointer ${
                    isSelected
                      ? "border-bronze ring-1 ring-bronze"
                      : "border-current/10 hover:border-current/25"
                  }`}
                >
                  <div className={`relative w-full ${frame.aspect} overflow-hidden bg-bone`}>
                    <img
                      src={frame.src}
                      alt={frame.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                    <div
                      className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                        isSelected
                          ? "bg-bronze text-alabaster shadow-md"
                          : "bg-ink/50 text-alabaster/85 group-hover:bg-ink/75"
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${isSelected ? "fill-current" : ""}`}
                      />
                    </div>
                    <span className="absolute bottom-3 left-3 text-[10px] uppercase tracking-[0.16em] px-2 py-0.5 rounded-sm bg-ink/65 backdrop-blur-xs text-alabaster">
                      {frame.ceremony}
                    </span>
                  </div>
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{frame.title}</span>
                    <span className="font-mono text-[11px] opacity-65 shrink-0">
                      {frame.filename}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {exportLog.length > 0 && (
            <div className="mt-6 p-4 rounded-sm bg-darkroom text-alabaster border border-darkroom-hairline font-mono text-xs space-y-1">
              {exportLog.map((line, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  {idx === exportLog.length - 1 && (
                    <Check className="w-3.5 h-3.5 text-sage shrink-0" />
                  )}
                  <span className={idx === 0 ? "text-bronze-soft" : "text-alabaster/85"}>
                    {line}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Studio Workflow */}
      <section id="workflow" className="max-w-6xl mx-auto px-6 py-20 border-b border-hairline">
        <div className="mb-12">
          <p className="text-[11px] uppercase tracking-[0.22em] text-stone mb-2">
            Architecture
          </p>
          <h2 className="font-serif text-3xl tracking-tight text-ink">
            Built for speed, privacy, and zero server bloat
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.num}
              className="p-6 rounded-sm border border-hairline bg-bone/40 space-y-3"
            >
              <span className="font-mono text-xs text-bronze">{step.num}</span>
              <h3 className="font-serif text-xl text-ink">{step.title}</h3>
              <p className="text-sm text-stone leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-3xl mx-auto px-6 py-20">
        <div className="mb-10 text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-stone mb-2">
            Questions
          </p>
          <h2 className="font-serif text-3xl tracking-tight text-ink">
            Studio &amp; Client Proofing FAQ
          </h2>
        </div>

        <div className="divide-y divide-hairline border-y border-hairline">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-medium text-sm sm:text-base text-ink">
                    {item.q}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-stone shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-3 text-sm text-stone leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-hairline bg-bone/40">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-bronze" />
            <span>Private Proofing by Praneeth Visuals</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-ink transition-colors">
              Studio Admin
            </Link>
            <span>&copy; 2026 Praneeth Visuals</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  Sparkles,
  Search,
  Heart,
  Zap,
  ArrowRight,
  CheckCircle2,
  Sliders,
  ChevronDown,
  ChevronUp,
  Terminal,
} from "lucide-react";

// Sample photos for the interactive live demo
const SAMPLE_DEMO_PHOTOS = [
  { id: 1, title: "Priya & Rahul Portrait", person: "bride", matchScore: 99.8, aspect: "aspect-[4/5]", bg: "bg-gradient-to-tr from-rose-900/40 via-stone-800 to-amber-900/30" },
  { id: 2, title: "Groom Haldi Ceremony", person: "groom", matchScore: 99.4, aspect: "aspect-[3/4]", bg: "bg-gradient-to-tr from-amber-900/40 via-stone-800 to-yellow-900/30" },
  { id: 3, title: "Family Stage Photo", person: "family", matchScore: 98.7, aspect: "aspect-[16/10]", bg: "bg-gradient-to-tr from-indigo-900/40 via-stone-800 to-rose-900/30" },
  { id: 4, title: "Bride Candid Laugh", person: "bride", matchScore: 99.9, aspect: "aspect-[3/4]", bg: "bg-gradient-to-tr from-rose-900/50 via-stone-800 to-stone-900" },
  { id: 5, title: "Groom Friends Dance", person: "groom", matchScore: 99.1, aspect: "aspect-[4/5]", bg: "bg-gradient-to-tr from-blue-900/40 via-stone-800 to-purple-900/30" },
  { id: 6, title: "Relatives Aarti Welcome", person: "family", matchScore: 97.9, aspect: "aspect-[16/10]", bg: "bg-gradient-to-tr from-orange-900/40 via-stone-800 to-amber-900/30" },
];

export default function LandingPage() {
  // Interactive demo states
  const [activeTab, setActiveTab] = useState<"face" | "heart" | "export">("face");
  const [selectedPerson, setSelectedPerson] = useState<string>("all");
  const [selectedHearts, setSelectedHearts] = useState<number[]>([1, 4]);
  const [simulatedExporting, setSimulatedExporting] = useState(false);
  const [exportTerminalOutput, setExportTerminalOutput] = useState<string[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  function toggleHeart(id: number) {
    setSelectedHearts((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function runSimulatedExport() {
    setSimulatedExporting(true);
    setExportTerminalOutput([
      "Reading selected.txt...",
      `Found ${selectedHearts.length} client chosen photos`,
      "Scanning studio drive D:\\Wedding_RAW\\...",
      "Matching files by name: _DSC0014.ARW, _DSC0089.ARW, _DSC0142.ARW...",
      `✓ Successfully copied ${selectedHearts.length} matching original RAW files into Selected_For_Album/`,
    ]);
    setTimeout(() => setSimulatedExporting(false), 800);
  }

  const filteredPhotos =
    selectedPerson === "all"
      ? SAMPLE_DEMO_PHOTOS
      : SAMPLE_DEMO_PHOTOS.filter((p) => p.person === selectedPerson);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200 font-sans">
      {/* 1. FLOATING NAVBAR */}
      <header className="fixed top-4 inset-x-0 z-50 flex justify-center px-4">
        <nav className="w-full max-w-5xl backdrop-blur-xl bg-zinc-900/80 border border-white/10 rounded-full px-5 py-3 flex items-center justify-between shadow-2xl shadow-black/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
              <Camera className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-base text-zinc-100">
                FotoStudio<span className="text-indigo-400 font-serif italic ml-0.5">AI</span>
              </span>
              <span className="text-[10px] font-mono tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                PRO 2.0
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-7 text-xs font-medium text-zinc-400">
            <a href="#features" className="hover:text-zinc-100 transition-colors">
              Features
            </a>
            <a href="#demo" className="hover:text-zinc-100 transition-colors">
              Live Demo
            </a>
            <a href="#how-it-works" className="hover:text-zinc-100 transition-colors">
              How It Works
            </a>
            <a href="#comparison" className="hover:text-zinc-100 transition-colors">
              Comparison
            </a>
            <a href="#pricing" className="hover:text-zinc-100 transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-zinc-100 transition-colors">
              FAQ
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="text-xs font-medium text-zinc-300 hover:text-white px-3.5 py-1.5 rounded-full transition-colors"
            >
              Studio Login
            </Link>
            <Link
              to="/login"
              className="text-xs font-semibold bg-white text-zinc-900 px-4 py-2 rounded-full hover:bg-zinc-200 transition-all shadow-md hover:shadow-indigo-500/10"
            >
              Get Started
            </Link>
          </div>
        </nav>
      </header>

      {/* 2. HERO SECTION */}
      <section className="relative pt-36 pb-20 md:pt-44 md:pb-28 overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-gradient-to-tr from-indigo-500/20 via-purple-500/15 to-transparent blur-[120px] pointer-events-none rounded-full" />

        <div className="max-w-5xl mx-auto px-6 text-center relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-xs font-medium text-zinc-300">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
            <span>AI Face Search &amp; Instant Gallery Delivery</span>
            <span className="text-zinc-600">&bull;</span>
            <span className="text-indigo-400">Zero Cloud Wait</span>
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-zinc-50 leading-[1.1] max-w-4xl mx-auto">
            Deliver 3,000 Event Photos in Minutes.{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-purple-300 to-rose-300 bg-clip-text text-transparent">
              Let Guests Find Themselves in Seconds.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto font-normal leading-relaxed">
            The next-generation photo gallery built for wedding &amp; event studios. Instant AI
            selfie search for guests, 1-tap heart selection for album clients, and 1-click RAW file
            export for your album designer.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-100 transition-all shadow-xl shadow-white/5 cursor-pointer"
            >
              <span>Create Your First Gallery</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#demo"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-zinc-900 border border-white/10 text-zinc-200 font-medium text-sm hover:bg-zinc-800 transition-all cursor-pointer"
            >
              <span>Try Live Interactive Demo</span>
              <Sliders className="w-4 h-4 text-zinc-400" />
            </a>
          </div>

          {/* Social Proof Metric Row */}
          <div className="pt-12 grid grid-cols-2 md:grid-cols-4 gap-6 max-w-3xl mx-auto border-t border-white/[0.08] text-center">
            <div>
              <div className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                2,500+
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">Studios Across India</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                99.8%
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">AI Face Accuracy</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                &lt; 3 Min
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">3,000 Photo Upload</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-extrabold text-white tracking-tight text-emerald-400">
                0 Egress
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">Unlimited Guest Views</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE "SHOW, DON'T TELL" DEMO WIDGET */}
      <section id="demo" className="py-20 bg-zinc-950/60 border-y border-white/[0.08] relative">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center space-y-3 mb-10">
            <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold font-mono">
              Live Interactive Simulation
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Experience It from Every Perspective
            </h2>
            <p className="text-sm text-zinc-400 max-w-xl mx-auto">
              Test how guests search their faces with AI, how couples heart their album photos, and
              how studios export RAW files in 1 click.
            </p>
          </div>

          {/* Interactive Container */}
          <div className="bg-zinc-900 border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
            {/* Perspective Tabs */}
            <div className="flex flex-wrap items-center justify-center gap-2 p-1 bg-zinc-950 rounded-xl border border-white/[0.08] max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setActiveTab("face")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "face"
                    ? "bg-zinc-800 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                1. Guest: AI Face Search
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("heart")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "heart"
                    ? "bg-zinc-800 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                2. Client: Album Hearting
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("export")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "export"
                    ? "bg-zinc-800 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                3. Studio: 1-Click RAW Export
              </button>
            </div>

            {/* TAB 1: AI FACE SEARCH SIMULATION */}
            {activeTab === "face" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-zinc-950/70 border border-white/[0.06]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                      <Search className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white">
                        Simulate Guest Selfie Scan
                      </div>
                      <div className="text-xs text-zinc-400">
                        Click a person below to see the AI face-filter in action:
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPerson("all")}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                        selectedPerson === "all"
                          ? "bg-white text-zinc-900 border-white font-medium"
                          : "bg-zinc-800 text-zinc-300 border-white/10 hover:border-white/30"
                      }`}
                    >
                      All Guests ({SAMPLE_DEMO_PHOTOS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPerson("bride")}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                        selectedPerson === "bride"
                          ? "bg-indigo-600 text-white border-indigo-500 font-medium"
                          : "bg-zinc-800 text-zinc-300 border-white/10 hover:border-white/30"
                      }`}
                    >
                      👰 Bride (Priya)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPerson("groom")}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                        selectedPerson === "groom"
                          ? "bg-indigo-600 text-white border-indigo-500 font-medium"
                          : "bg-zinc-800 text-zinc-300 border-white/10 hover:border-white/30"
                      }`}
                    >
                      🤵 Groom (Rahul)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPerson("family")}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                        selectedPerson === "family"
                          ? "bg-indigo-600 text-white border-indigo-500 font-medium"
                          : "bg-zinc-800 text-zinc-300 border-white/10 hover:border-white/30"
                      }`}
                    >
                      👨‍👩‍👧 Family &amp; Friends
                    </button>
                  </div>
                </div>

                {/* Simulated Photo Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className={`relative rounded-xl overflow-hidden border border-white/10 ${photo.bg} ${photo.aspect} flex flex-col justify-end p-3.5 group`}
                    >
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur text-[10px] font-mono text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{photo.matchScore}% Match</span>
                      </div>
                      <div className="relative z-10">
                        <div className="text-xs font-medium text-white truncate">{photo.title}</div>
                        <div className="text-[10px] text-zinc-400">Indexed from camera RAW</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: CLIENT ALBUM HEARTING SIMULATION */}
            {activeTab === "heart" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-zinc-950/70 border border-white/[0.06]">
                  <div>
                    <div className="text-sm font-semibold text-white">Client Selection Mode</div>
                    <div className="text-xs text-zinc-400">
                      Tap the heart icon on any photo to watch the live counter update.
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                    <span className="text-xs font-mono font-medium text-white">
                      {selectedHearts.length} / 5 Selected
                    </span>
                    <div className="w-28 h-2 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500 transition-all duration-300"
                        style={{ width: `${(selectedHearts.length / 5) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {SAMPLE_DEMO_PHOTOS.map((photo) => {
                    const isHearted = selectedHearts.includes(photo.id);
                    return (
                      <div
                        key={photo.id}
                        onClick={() => toggleHeart(photo.id)}
                        className={`relative rounded-xl overflow-hidden border cursor-pointer transition-all ${
                          isHearted ? "border-rose-500/80 ring-2 ring-rose-500/30" : "border-white/10"
                        } ${photo.bg} ${photo.aspect} flex flex-col justify-end p-3.5`}
                      >
                        <button
                          type="button"
                          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                            isHearted
                              ? "bg-rose-600 text-white shadow-lg"
                              : "bg-black/50 text-white hover:bg-black/80"
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isHearted ? "fill-white" : ""}`} />
                        </button>
                        <div className="text-xs font-medium text-white">{photo.title}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: 1-CLICK RAW EXPORT SIMULATION */}
            {activeTab === "export" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-zinc-950/70 border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Automated RAW File Auto-Copy Script
                    </div>
                    <div className="text-xs text-zinc-400">
                      The editor runs this 1-click script to pull matching RAW files from the local drive.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={runSimulatedExport}
                    disabled={simulatedExporting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Run Simulated Script</span>
                  </button>
                </div>

                {/* Simulated Terminal Box */}
                <div className="bg-black/90 border border-zinc-800 rounded-xl p-4 font-mono text-xs text-emerald-400 space-y-1.5 h-44 overflow-y-auto">
                  <div className="text-zinc-500">$ ./copy-selected-windows.bat</div>
                  {exportTerminalOutput.length === 0 ? (
                    <div className="text-zinc-600 italic">
                      Click &quot;Run Simulated Script&quot; above to see how 300 RAW files are pulled in 5 seconds...
                    </div>
                  ) : (
                    exportTerminalOutput.map((line, i) => (
                      <div key={i} className={line.startsWith("✓") ? "text-emerald-300 font-bold" : ""}>
                        {line}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. BENTO GRID FEATURES (FotoOwl Competitor Set) */}
      <section id="features" className="py-24 max-w-5xl mx-auto px-6 space-y-12">
        <div className="text-center space-y-3">
          <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold font-mono">
            Everything Event Studios Need
          </span>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Built for Heavy Volume &amp; Zero Stress
          </h2>
          <p className="text-sm text-zinc-400 max-w-xl mx-auto">
            Traditional tools force you into slow uploads, heavy storage fees, and confusing WhatsApp lists.
            FotoStudio AI automates the entire workflow.
          </p>
        </div>

        {/* Bento Grid Container */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Bento Card 1: AI Face Recognition (Span 2) */}
          <div className="md:col-span-2 bg-zinc-900 border border-white/10 rounded-2xl p-7 relative overflow-hidden group hover:border-white/20 transition-all">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-5">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              Instant AI Face Search &amp; Guest Selfies
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Guests simply scan a table QR code or upload a selfie. Our vector AI engine finds every
              single photo they appear in across thousands of ceremony shots in under 10 milliseconds.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-300">
              <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10">
                512-dim Vector Search
              </span>
              <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10">
                &lt; 10ms Latency
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                99.8% Match Accuracy
              </span>
            </div>
          </div>

          {/* Bento Card 2: 1-Click RAW File Script (Span 1) */}
          <div className="bg-zinc-900 border border-white/10 rounded-2xl p-7 relative overflow-hidden hover:border-white/20 transition-all">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center mb-5">
              <Terminal className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">1-Click RAW File Copy</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              No more matching file numbers manually. Download a 1-click script that finds and copies
              your original Sony ARW, Canon CR3, or Nikon NEF files straight into your album folder.
            </p>
          </div>

          {/* Bento Card 3: Direct Camera RAW & iPhone HEIC Drag (Span 1) */}
          <div className="bg-zinc-900 border border-white/10 rounded-2xl p-7 relative overflow-hidden hover:border-white/20 transition-all">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center mb-5">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Direct RAW &amp; HEIC Drag</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Never export JPEGs in Lightroom before uploading. Drop entire folders of RAW files or
              iPhone HEIC photos directly—our browser engine extracts previews on the fly.
            </p>
          </div>

          {/* Bento Card 4: Zero-Bandwidth Browser Resizer (Span 2) */}
          <div className="md:col-span-2 bg-zinc-900 border border-white/10 rounded-2xl p-7 relative overflow-hidden hover:border-white/20 transition-all">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-5">
              <Sliders className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              Zero Cloud Bandwidth Lag (3,000 Photos in 3 Minutes)
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Instead of uploading 75 GB of raw files and waiting hours on a slow connection, our local
              Web Workers generate 400px thumbnails and 2560px crystal-clear WebP previews on your
              machine before uploading.
            </p>
            <div className="mt-5 text-xs text-zinc-400 flex items-center gap-3">
              <span className="text-white font-bold">75 GB Original Upload</span>
              <span className="text-indigo-400">&rarr;</span>
              <span className="text-emerald-400 font-bold">1.6 GB Lightweight Previews</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS (3-Step Animated Flow) */}
      <section id="how-it-works" className="py-20 bg-zinc-950 border-t border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-6 space-y-12">
          <div className="text-center space-y-3">
            <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold font-mono">
              Simple 3-Step Flow
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              How Event Studios Work With Us
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-white/10 space-y-4">
              <div className="w-10 h-10 rounded-full bg-white text-zinc-950 font-bold flex items-center justify-center text-sm">
                1
              </div>
              <h3 className="text-lg font-bold text-white">Drag &amp; Drop Entire Folders</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Drop your raw shoot folders directly. The browser auto-resizes to 2560px sRGB WebP and
                pushes directly to cloud storage in 2 to 3 minutes.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-white/10 space-y-4">
              <div className="w-10 h-10 rounded-full bg-white text-zinc-950 font-bold flex items-center justify-center text-sm">
                2
              </div>
              <h3 className="text-lg font-bold text-white">1-Click WhatsApp &amp; QR Share</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Send the private password link to the couple on WhatsApp, or print the table QR cards for
                guests to find their selfies during the reception.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-white/10 space-y-4">
              <div className="w-10 h-10 rounded-full bg-white text-zinc-950 font-bold flex items-center justify-center text-sm">
                3
              </div>
              <h3 className="text-lg font-bold text-white">1-Click Album RAW Handoff</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                When the client locks their 300 selections, download your auto-copy script. Run it on
                your local drive and design the album immediately.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. COMPARISON TABLE */}
      <section id="comparison" className="py-20 max-w-5xl mx-auto px-6 space-y-10">
        <div className="text-center space-y-3">
          <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold font-mono">
            Why Switch
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            See How We Compare
          </h2>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-zinc-900/60">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-zinc-400 bg-zinc-950/70">
                <th className="py-4 px-6">Feature</th>
                <th className="py-4 px-6">Google Drive / Pen Drives</th>
                <th className="py-4 px-6">Pixieset / Cloudspot</th>
                <th className="py-4 px-6 text-white font-bold bg-indigo-950/40 border-l border-indigo-500/30">
                  FotoStudio AI
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              <tr>
                <td className="py-4 px-6 font-medium text-white">3,000 Photo Upload Time</td>
                <td className="py-4 px-6 text-zinc-400">2 to 3 Hours</td>
                <td className="py-4 px-6 text-zinc-400">1 to 2 Hours</td>
                <td className="py-4 px-6 text-emerald-400 font-semibold bg-indigo-950/20 border-l border-indigo-500/20">
                  2 to 4 Minutes
                </td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-medium text-white">Guest Photo Search</td>
                <td className="py-4 px-6 text-zinc-400">Manual scrolling</td>
                <td className="py-4 px-6 text-zinc-400">Manual scrolling</td>
                <td className="py-4 px-6 text-emerald-400 font-semibold bg-indigo-950/20 border-l border-indigo-500/20">
                  Instant Selfie Match (&lt;10ms)
                </td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-medium text-white">Client Album Selection</td>
                <td className="py-4 px-6 text-zinc-400">Messy WhatsApp screenshots</td>
                <td className="py-4 px-6 text-zinc-400">Basic CSV export</td>
                <td className="py-4 px-6 text-emerald-400 font-semibold bg-indigo-950/20 border-l border-indigo-500/20">
                  1-Click Auto-Copy RAW Script
                </td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-medium text-white">Camera RAW / HEIC Support</td>
                <td className="py-4 px-6 text-zinc-400">Only if uploaded as heavy files</td>
                <td className="py-4 px-6 text-zinc-400">JPEGs only</td>
                <td className="py-4 px-6 text-emerald-400 font-semibold bg-indigo-950/20 border-l border-indigo-500/20">
                  Direct ARW, CR3, NEF &amp; HEIC Drag
                </td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-medium text-white">Monthly Storage Fees</td>
                <td className="py-4 px-6 text-zinc-400">₹650–₹1,500/mo</td>
                <td className="py-4 px-6 text-zinc-400">₹1,500–₹4,000/mo</td>
                <td className="py-4 px-6 text-emerald-400 font-semibold bg-indigo-950/20 border-l border-indigo-500/20">
                  ₹0 to ₹100/mo (Zero Egress)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. PRICING SECTION (INR Friendly) */}
      <section id="pricing" className="py-20 bg-zinc-950 border-t border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-6 space-y-12">
          <div className="text-center space-y-3">
            <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold font-mono">
              Predictable Studio Pricing
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              No Hidden Charges. No Expensive Egress.
            </h2>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto">
              Save thousands every wedding season compared to legacy platforms.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
            {/* Plan 1 */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900 p-8 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-white">Single Event Pass</h3>
                <p className="text-xs text-zinc-400 mt-1">Perfect for trying on your next wedding</p>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-extrabold text-white">₹499</span>
                <span className="text-xs text-zinc-400">/ event</span>
              </div>
              <ul className="space-y-2.5 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Up to 3,000 photos per event</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>AI Face Recognition &amp; Search</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>1-Click RAW File Editor Export Script</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Active for 45 days</span>
                </li>
              </ul>
              <Link
                to="/login"
                className="block text-center w-full py-2.5 rounded-lg border border-white/10 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Create Event Gallery
              </Link>
            </div>

            {/* Plan 2: Pro */}
            <div className="rounded-2xl border-2 border-indigo-500/80 bg-zinc-900 p-8 space-y-6 relative shadow-xl shadow-indigo-500/10">
              <span className="absolute -top-3 right-6 text-[10px] font-mono font-semibold px-3 py-0.5 rounded-full bg-indigo-600 text-white shadow-md">
                MOST POPULAR
              </span>
              <div>
                <h3 className="text-lg font-bold text-white">Studio Pro Plan</h3>
                <p className="text-xs text-zinc-400 mt-1">For busy studios with multiple events monthly</p>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-extrabold text-white">₹1,499</span>
                <span className="text-xs text-zinc-400">/ month</span>
              </div>
              <ul className="space-y-2.5 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Unlimited Events &amp; Galleries</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Custom Studio Domain (gallery.yourstudio.com)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Studio Watermark on guest downloads</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Printable Table QR Standees</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Priority WhatsApp support</span>
                </li>
              </ul>
              <Link
                to="/login"
                className="block text-center w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ ACCORDION */}
      <section id="faq" className="py-20 max-w-3xl mx-auto px-6 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-bold tracking-tight text-white">Frequently Asked Questions</h2>
          <p className="text-xs text-zinc-400">Everything you need to know about the platform.</p>
        </div>

        <div className="space-y-3">
          {[
            {
              q: "Can I drag my camera RAW files (Sony ARW, Canon CR3, Nikon NEF) directly?",
              a: "Yes! Our built-in browser engine automatically scans RAW containers and extracts the high-resolution embedded preview in ~25 milliseconds. You never have to wait for Lightroom batch exports.",
            },
            {
              q: "How does the editor hand-off script work?",
              a: "When your client locks their final selections, you download a 1-click script (copy-selected-windows.bat or copy-selected-mac.command). Drop it into your local RAW photo folder, double-click it, and it automatically copies all selected RAW files into a new Selected_For_Album folder in seconds.",
            },
            {
              q: "How does AI Face Search work for wedding guests?",
              a: "Guests scan the table QR code at the event or open the gallery link, snap a quick selfie, and our vector search engine immediately filters the entire event gallery to show only photos containing that guest's face.",
            },
            {
              q: "Are my photos protected from unauthorized downloads?",
              a: "Yes! Previews are protected by session cookies, right-click and mobile long-press saves are casually blocked, and original untouched files stay safely on your local studio drive.",
            },
          ].map((faq, i) => (
            <div
              key={i}
              className="border border-white/10 rounded-xl bg-zinc-900/60 overflow-hidden transition-all"
            >
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full py-4 px-5 text-left flex items-center justify-between text-sm font-semibold text-white cursor-pointer"
              >
                <span>{faq.q}</span>
                {openFaq === i ? (
                  <ChevronUp className="w-4 h-4 text-zinc-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                )}
              </button>
              {openFaq === i && (
                <div className="px-5 pb-4 text-xs text-zinc-400 leading-relaxed border-t border-white/[0.05] pt-3">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 9. HIGH-CONVERTING BOTTOM CTA */}
      <section className="py-20 border-t border-white/10 bg-gradient-to-b from-zinc-950 to-zinc-900 text-center">
        <div className="max-w-3xl mx-auto px-6 space-y-6">
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Ready to Deliver Stunning Event Galleries?
          </h2>
          <p className="text-sm text-zinc-400 max-w-xl mx-auto">
            Join forward-thinking event photography studios across India. Start for free with zero setup
            fees.
          </p>
          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-white text-zinc-950 font-bold text-sm hover:bg-zinc-200 transition-all shadow-2xl cursor-pointer"
            >
              <span>Launch Your Studio Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 10. EDITORIAL FOOTER */}
      <footer className="py-10 border-t border-white/[0.08] text-xs text-zinc-500">
        <div className="max-w-5xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Camera className="w-3 h-3" />
            </div>
            <span className="font-semibold text-zinc-400">FotoStudio AI</span>
            <span>&bull;</span>
            <span>Fast Photo Upload &amp; Client Selection</span>
          </div>

          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-zinc-300">
              Studio Login
            </Link>
            <a href="#features" className="hover:text-zinc-300">
              Features
            </a>
            <a href="#pricing" className="hover:text-zinc-300">
              Pricing
            </a>
            <span>&copy; {new Date().getFullYear()} FotoStudio AI</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

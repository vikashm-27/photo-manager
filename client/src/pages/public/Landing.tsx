import { useState, type FormEvent, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Camera, Heart, Sparkles, Terminal } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState("");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 10, y: nx * 12 });
  }

  function handleOpenGallery(e: FormEvent) {
    e.preventDefault();
    const clean = slug.trim().replace(/^.*\/g\//, "").replace(/^\/+|\/+$/g, "");
    if (clean) navigate(`/g/${clean}`);
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900 flex flex-col">
      {/* Minimalist Header */}
      <header className="border-b border-stone-200/80 bg-[#FAF9F6]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full border border-stone-300 bg-white flex items-center justify-center">
              <Camera className="w-4 h-4 text-zinc-900" strokeWidth={1.5} />
            </span>
            <span className="font-serif text-lg tracking-tight text-zinc-900">
              Studio Gallery
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
            >
              Studio Sign In
            </Link>
            <Link
              to="/admin"
              className="px-4 py-2 bg-zinc-900 text-white text-xs font-medium rounded-full hover:bg-zinc-800 transition-colors"
            >
              Open Workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Hero with 3D Perspective Photo Stack */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-400 font-medium">
              Editorial Client Proofing
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] tracking-tight text-zinc-900">
              Timeless galleries,{" "}
              <span className="italic font-normal text-zinc-600">
                effortless
              </span>{" "}
              album selection.
            </h1>
            <p className="text-sm sm:text-base text-zinc-500 leading-relaxed max-w-md">
              Private, password-protected wedding &amp; event galleries with instant
              AI face search and 1-click Lightroom export.
            </p>

            {/* Quick Client Gallery Access */}
            <form
              onSubmit={handleOpenGallery}
              className="flex flex-col sm:flex-row gap-2.5 max-w-md pt-2"
            >
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Enter gallery code (e.g. lmygxntmFIcD)"
                className="flex-1 px-4 py-2.5 text-sm bg-white border border-stone-200 rounded-full focus:outline-none focus:border-zinc-900 transition-colors"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Open Gallery
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* 3D Interactive Photo Stack */}
          <div
            className="lg:col-span-6 flex items-center justify-center py-6"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          >
            <div
              className="relative w-72 sm:w-80 h-96 transition-transform duration-300 ease-out"
              style={{
                transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                transformStyle: "preserve-3d",
              }}
            >
              {/* Back left card */}
              <div
                className="absolute inset-0 rounded-xl bg-stone-200 border border-stone-300/80 shadow-lg overflow-hidden"
                style={{
                  transform: "translateZ(-40px) translateX(-28px) rotate(-6deg)",
                }}
              >
                <div className="w-full h-full bg-gradient-to-br from-stone-300 via-stone-200 to-stone-100" />
              </div>

              {/* Back right card */}
              <div
                className="absolute inset-0 rounded-xl bg-stone-100 border border-stone-300/80 shadow-lg overflow-hidden"
                style={{
                  transform: "translateZ(-20px) translateX(26px) rotate(5deg)",
                }}
              >
                <div className="w-full h-full bg-gradient-to-tr from-amber-50 via-stone-100 to-stone-200" />
              </div>

              {/* Front Hero Card */}
              <div
                className="absolute inset-0 rounded-xl bg-white border border-stone-200 shadow-2xl p-3 flex flex-col justify-between"
                style={{ transform: "translateZ(24px)" }}
              >
                <div className="flex-1 rounded-lg bg-gradient-to-b from-zinc-900 via-zinc-800 to-stone-700 relative overflow-hidden flex items-end p-5">
                  <div className="text-white space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-300">
                      Private Collection
                    </p>
                    <p className="font-serif text-xl">The Wedding Edit</p>
                  </div>
                  <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 flex items-center justify-center shadow-sm">
                    <Heart className="w-4 h-4 text-rose-700 fill-rose-700" />
                  </div>
                </div>
                <div className="pt-3 px-1 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                  <span>3,000+ Photos</span>
                  <span>450 Selected</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Pillar Editorial Features */}
        <section className="border-t border-stone-200/80 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-16 grid sm:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <Heart className="w-5 h-5 text-zinc-800" strokeWidth={1.5} />
              <h2 className="font-serif text-lg text-zinc-900">
                Private Client Proofing
              </h2>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Password-protected galleries with atomic selection limits and real-time
                family sync across devices.
              </p>
            </div>

            <div className="space-y-2.5">
              <Sparkles className="w-5 h-5 text-zinc-800" strokeWidth={1.5} />
              <h2 className="font-serif text-lg text-zinc-900">
                AI Face Search (AuraFace)
              </h2>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Guests snap one selfie to filter 3,000+ wedding photos in under a
                second using 512-dim pgvector matching.
              </p>
            </div>

            <div className="space-y-2.5">
              <Terminal className="w-5 h-5 text-zinc-800" strokeWidth={1.5} />
              <h2 className="font-serif text-lg text-zinc-900">
                1-Click Album Export
              </h2>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Export client picks directly to Lightroom filters, CSV with editing
                notes, or automated Windows/Mac copy scripts.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

import { useState, type FormEvent, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Heart } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState("");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 8, y: nx * 10 });
  }

  function handleOpenGallery(e: FormEvent) {
    e.preventDefault();
    const raw = slug.trim().replace(/^.*\/g\//, "");
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, "");
    if (clean) navigate(`/g/${clean}`);
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413] flex flex-col">
      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E8E5DF]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center" aria-label="Mementa Home">
            <img
              src="/mementa-logo.png"
              alt="Mementa"
              className="h-7 sm:h-8 w-auto mix-blend-multiply"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-[#6B6862]">
            <a href="#features" className="hover:text-[#141413] transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-[#141413] transition-colors">
              Workflow
            </a>
            <a href="#pricing" className="hover:text-[#141413] transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-4">
            <Link
              to="/admin/login"
              className="text-xs font-medium text-[#6B6862] hover:text-[#141413] transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/admin/signup"
              className="px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-full hover:bg-zinc-800 transition-colors"
            >
              Start Free
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Hero */}
        <section className="max-w-6xl mx-auto px-6 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#6B6862] font-medium">
              Editorial Client Proofing
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.06] tracking-tight text-[#141413]">
              Timeless galleries,{" "}
              <span className="italic font-normal text-[#6B6862]">
                effortless
              </span>{" "}
              album selection.
            </h1>
            <p className="text-sm sm:text-base text-[#6B6862] leading-relaxed max-w-md">
              Private, PIN-protected wedding galleries with sub-second AI face search
              and 1-click RAW album export.
            </p>

            <div className="space-y-3 pt-2 max-w-md">
              <form onSubmit={handleOpenGallery} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="Enter gallery code"
                  aria-label="Gallery code"
                  className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#E8E5DF] rounded-full text-[#141413] placeholder:text-[#6B6862]/60 focus:outline-none focus:border-[#141413] transition-colors"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Open Gallery
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <p className="text-xs text-[#6B6862]">
                Are you a wedding studio?{" "}
                <Link
                  to="/admin/signup"
                  className="text-[#141413] font-medium underline underline-offset-4 hover:opacity-80"
                >
                  Create your free studio →
                </Link>
              </p>
            </div>
          </div>

          {/* Tactile Stacked Gallery Card */}
          <div
            className="lg:col-span-6 flex items-center justify-center py-4"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          >
            <div
              className="relative w-72 sm:w-80 h-[400px] transition-transform duration-200 ease-out"
              style={{
                transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                transformStyle: "preserve-3d",
              }}
            >
              <div
                className="absolute inset-0 rounded-xl bg-[#EAE6DF] border border-[#E8E5DF] shadow-md"
                style={{ transform: "translateZ(-32px) translateX(-22px) rotate(-5deg)" }}
              />
              <div
                className="absolute inset-0 rounded-xl bg-[#F2EFE9] border border-[#E8E5DF] shadow-md"
                style={{ transform: "translateZ(-16px) translateX(20px) rotate(4deg)" }}
              />
              <div
                className="absolute inset-0 rounded-xl bg-white border border-[#E8E5DF] shadow-xl p-3 flex flex-col justify-between"
                style={{ transform: "translateZ(20px)" }}
              >
                <div className="flex-1 rounded-lg bg-zinc-900 relative overflow-hidden flex items-end p-5">
                  <img
                    src="/images/hero-wedding.jpg"
                    alt="Indian wedding editorial portrait"
                    className="absolute inset-0 w-full h-full object-cover object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="relative text-white space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-300">
                      Private Collection
                    </p>
                    <p className="font-serif text-2xl">The Wedding Edit</p>
                  </div>
                  <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 flex items-center justify-center shadow-sm">
                    <Heart className="w-4 h-4 text-[#9F1239] fill-[#9F1239]" />
                  </div>
                </div>
                <div className="pt-3 px-1 flex items-center justify-between text-[11px] text-[#6B6862] tabular-nums">
                  <span>3,000+ Photos</span>
                  <span>450 Selected</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Editorial Feature Section */}
        <section id="features" className="border-t border-[#E8E5DF] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-20">
            <div className="max-w-lg mb-12">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Built for Indian Weddings
              </p>
              <h2 className="font-serif text-3xl text-[#141413] mt-2">
                Crafted for speed, privacy, and{" "}
                <span className="italic font-normal text-[#6B6862]">zero clutter.</span>
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-6 rounded-xl border border-[#E8E5DF] bg-[#FAF9F6]/60 space-y-2.5">
                <p className="text-[11px] font-mono text-[#6B6862]">01</p>
                <h3 className="font-serif text-lg text-[#141413]">Browser-Side Speed</h3>
                <p className="text-xs text-[#6B6862] leading-relaxed">
                  Upload 500+ wedding photos in minutes with automatic RAW skipping and WebP optimization.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-[#E8E5DF] bg-[#FAF9F6]/60 space-y-2.5">
                <p className="text-[11px] font-mono text-[#6B6862]">02</p>
                <h3 className="font-serif text-lg text-[#141413]">Instant Face Search</h3>
                <p className="text-xs text-[#6B6862] leading-relaxed">
                  Guests snap a selfie to find every photo they appear in—selfies are never stored.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-[#E8E5DF] bg-[#FAF9F6]/60 space-y-2.5">
                <p className="text-[11px] font-mono text-[#6B6862]">03</p>
                <h3 className="font-serif text-lg text-[#141413]">1-Click RAW Export</h3>
                <p className="text-xs text-[#6B6862] leading-relaxed">
                  Export a .bat / .sh script that copies the client&apos;s hearted RAW files straight from your studio drive.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-[#E8E5DF] bg-[#FAF9F6]/60 space-y-2.5">
                <p className="text-[11px] font-mono text-[#6B6862]">04</p>
                <h3 className="font-serif text-lg text-[#141413]">Private by Default</h3>
                <p className="text-xs text-[#6B6862] leading-relaxed">
                  PIN-locked galleries, zero public bucket links, and custom studio branding.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Simple Transparent Pricing */}
        <section id="pricing" className="border-t border-[#E8E5DF] bg-[#FAF9F6]">
          <div id="workflow" className="max-w-4xl mx-auto px-6 py-20">
            <div className="text-center mb-12">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Transparent Pricing
              </p>
              <h2 className="font-serif text-3xl text-[#141413] mt-2">
                Start free, scale with your studio.
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
              <div className="p-8 rounded-xl bg-white border border-[#E8E5DF] flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-[#6B6862] font-medium">
                    Starter (Free Pilot)
                  </p>
                  <p className="font-serif text-3xl text-[#141413] tabular-nums">
                    ₹0 <span className="text-sm font-sans text-[#6B6862]">/ month</span>
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-[#6B6862]">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> Up to 3 active events
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> 5 GB WebP gallery storage
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> AI Face Search &amp; RAW export
                    </li>
                  </ul>
                </div>
                <Link
                  to="/admin/signup"
                  className="w-full py-2.5 text-center border border-[#E8E5DF] rounded-full text-xs font-medium text-[#141413] hover:border-[#141413] transition-colors"
                >
                  Start Free Pilot
                </Link>
              </div>

              <div className="p-8 rounded-xl bg-white border border-[#141413] flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-[#141413] font-medium">
                    Pro Studio
                  </p>
                  <p className="font-serif text-3xl text-[#141413] tabular-nums">
                    ₹1,499 <span className="text-sm font-sans text-[#6B6862]">/ month</span>
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-[#6B6862]">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> Unlimited wedding events
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> 100 GB WebP gallery storage
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#141413]" /> Custom domain &amp; priority support
                    </li>
                  </ul>
                </div>
                <Link
                  to="/admin/signup"
                  className="w-full py-2.5 text-center bg-[#141413] text-[#FAF9F6] rounded-full text-xs font-medium hover:bg-zinc-800 transition-colors"
                >
                  Create Pro Studio
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#E8E5DF] bg-white">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B6862]">
          <img
            src="/mementa-logo.png"
            alt="Mementa"
            className="h-6 w-auto mix-blend-multiply"
          />
          <div className="flex items-center gap-6">
            <a href="#" className="hover:text-[#141413]">Client Access</a>
            <Link to="/admin/login" className="hover:text-[#141413]">Studio Sign In</Link>
            <Link to="/admin/signup" className="hover:text-[#141413]">Create Studio</Link>
          </div>
          <span>&copy; {new Date().getFullYear()} Mementa</span>
        </div>
      </footer>
    </div>
  );
}

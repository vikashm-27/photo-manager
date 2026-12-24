import { useState, type FormEvent, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, Heart, KeyRound, X } from "lucide-react";

const FAQS = [
  {
    q: "Are guest selfies ever saved or stored?",
    a: "Never. Under India's DPDP Act principles, selfies used in Find My Photos are processed strictly in memory (RAM) to match faces and immediately discarded.",
  },
  {
    q: "Are my original RAW files safe?",
    a: "Yes. Only lightweight WebP thumbnails and previews are uploaded from your browser. Your original RAW files stay safely on your studio hard drive, and our export script copies only the selected ones.",
  },
  {
    q: "Does it work well on phones and WhatsApp links?",
    a: "Yes. Every gallery link opens cleanly in iPhone Safari, Android Chrome, and WhatsApp's in-app browser with instant BlurHash loading and zero-gap horizontal rows.",
  },
  {
    q: "Can clients download full-resolution originals?",
    a: "No—proofing galleries are view-only by default. Clients can zoom, compare, heart up to your limit, leave editing notes, and submit their final album.",
  },
  {
    q: "What happens if my studio hits its storage limit?",
    a: "Your live client galleries stay online and submissions keep working. Only new photo uploads pause until you upgrade or free up space.",
  },
];

export default function Landing() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState("");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [billingAnnual, setBillingAnnual] = useState(false);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [whiteLabelStudio, setWhiteLabelStudio] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
    if (clean) {
      setGuestModalOpen(false);
      navigate(`/g/${clean}`);
    }
  }

  const fmt = (inrMo: number, usdMo: number) => {
    const mult = billingAnnual ? 10 : 1;
    const suffix = billingAnnual ? "/ year" : "/ month";
    if (inrMo === 0) return { price: currency === "INR" ? "₹0" : "$0", suffix: "/ month" };
    return {
      price:
        currency === "INR"
          ? `₹${(inrMo * mult).toLocaleString("en-IN")}`
          : `$${usdMo * mult}`,
      suffix,
    };
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413] flex flex-col">
      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E8E5DF]">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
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
            <a href="#faq" className="hover:text-[#141413] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setGuestModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#6B6862] hover:text-[#141413] transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Guest Access
            </button>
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
        {/* Studio-First Editorial Hero */}
        <section className="max-w-6xl mx-auto px-6 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#6B6862] font-medium">
              Editorial Client Proofing
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.06] tracking-tight text-[#141413]">
              Timeless galleries,{" "}
              <span className="italic font-normal text-[#6B6862]">effortless</span>{" "}
              album selection.
            </h1>
            <p className="text-sm sm:text-base text-[#6B6862] leading-relaxed max-w-md">
              Private, PIN-protected wedding galleries with sub-second AI face search
              and 1-click RAW album export—built for modern studios.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/admin/signup"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-[#FAF9F6] text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 transition-colors"
              >
                Start Free Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-[#E8E5DF] text-[#141413] text-xs font-medium tracking-wide rounded-full hover:border-[#141413] transition-colors"
              >
                Explore Live Sample
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setGuestModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs text-[#6B6862] hover:text-[#141413] underline underline-offset-4 cursor-pointer"
            >
              Have a gallery code? Open guest gallery →
            </button>
          </div>

          {/* Tactile Stacked Gallery Card */}
          <div
            className="lg:col-span-6 flex items-center justify-center py-4"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          >
            <Link
              to="/demo"
              className="relative w-72 sm:w-80 h-[400px] transition-transform duration-200 ease-out block"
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
                      Live Sample Collection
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
            </Link>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-[#E8E5DF] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-20">
            <div className="max-w-2xl mb-12">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Built for Indian Weddings
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#141413] mt-2 leading-tight">
                Crafted for speed, privacy, and{" "}
                <span className="italic font-normal text-[#6B6862]">zero clutter.</span>
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  num: "01",
                  title: "Browser-Side Speed",
                  desc: "Upload 500+ wedding photos in minutes with automatic RAW skipping and WebP optimization.",
                },
                {
                  num: "02",
                  title: "Instant Face Search",
                  desc: "Guests snap a selfie to find every photo they appear in—selfies are never stored.",
                },
                {
                  num: "03",
                  title: "1-Click RAW Export",
                  desc: "Export a .bat / .command script that copies the client's hearted RAW files straight from your studio drive.",
                },
                {
                  num: "04",
                  title: "Private by Default",
                  desc: "PIN-locked galleries, zero public bucket links, and custom studio branding.",
                },
              ].map((f) => (
                <div
                  key={f.num}
                  className="p-6 rounded-xl border border-[#E8E5DF] bg-[#FAF9F6]/60 space-y-2.5"
                >
                  <p className="text-[11px] font-mono text-[#6B6862]">{f.num}</p>
                  <h3 className="font-serif text-lg text-[#141413]">{f.title}</h3>
                  <p className="text-xs text-[#6B6862] leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3-Step Workflow + White-Label Preview */}
        <section id="workflow" className="border-t border-[#E8E5DF] bg-[#FAF9F6]">
          <div className="max-w-6xl mx-auto px-6 py-20 space-y-16">
            <div className="text-center max-w-xl mx-auto">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Simple Workflow
              </p>
              <h2 className="font-serif text-3xl text-[#141413] mt-2">
                From memory card to final album in 3 steps.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  step: "01",
                  title: "Upload & Auto-Index",
                  desc: "Drag ceremony folders in your browser. WebP previews resize locally and faces index for instant search.",
                },
                {
                  step: "02",
                  title: "Share Venue QR & PIN",
                  desc: "Send a clean gallery link on WhatsApp or print a table QR card for wedding guests.",
                },
                {
                  step: "03",
                  title: "Couple Picks & RAW Export",
                  desc: "Couples heart up to their limit, add notes, and submit. Copy the matching RAW files in one click.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-6 rounded-xl bg-white border border-[#E8E5DF] space-y-2"
                >
                  <span className="font-mono text-xs text-[#9a6b4c]">{item.step}</span>
                  <h3 className="font-serif text-xl text-[#141413]">{item.title}</h3>
                  <p className="text-xs text-[#6B6862] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            {/* White-Label Preview Toggle */}
            <div className="max-w-2xl mx-auto rounded-xl border border-[#E8E5DF] bg-white p-6 sm:p-8 text-center space-y-4">
              <div className="flex items-center justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setWhiteLabelStudio(false)}
                  className={`px-3.5 py-1.5 rounded-full border cursor-pointer transition-colors ${
                    !whiteLabelStudio
                      ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                      : "bg-white text-[#6B6862] border-[#E8E5DF]"
                  }`}
                >
                  Starter Footer
                </button>
                <button
                  type="button"
                  onClick={() => setWhiteLabelStudio(true)}
                  className={`px-3.5 py-1.5 rounded-full border cursor-pointer transition-colors ${
                    whiteLabelStudio
                      ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                      : "bg-white text-[#6B6862] border-[#E8E5DF]"
                  }`}
                >
                  White-Label Studio
                </button>
              </div>
              <div className="py-5 border-t border-b border-[#E8E5DF]">
                {whiteLabelStudio ? (
                  <div>
                    <p className="font-serif text-xl text-[#141413]">Your Studio Name</p>
                    <p className="text-[11px] text-[#6B6862] mt-1">
                      gallery.yourstudio.com &middot; Zero Mementa branding
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-serif text-lg text-[#141413]">Your Studio Name</p>
                    <p className="text-[11px] text-[#6B6862] mt-1">
                      Curated with Mementa
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3-Tier Commercial Pricing */}
        <section id="pricing" className="border-t border-[#E8E5DF] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-20">
            <div className="text-center mb-10 space-y-4">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Transparent Pricing
              </p>
              <h2 className="font-serif text-3xl text-[#141413]">
                Start free, scale with your studio.
              </h2>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <div className="inline-flex items-center p-1 rounded-full bg-[#FAF9F6] border border-[#E8E5DF] text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingAnnual(false)}
                    className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-colors ${
                      !billingAnnual ? "bg-[#141413] text-[#FAF9F6]" : "text-[#6B6862]"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingAnnual(true)}
                    className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-colors ${
                      billingAnnual ? "bg-[#141413] text-[#FAF9F6]" : "text-[#6B6862]"
                    }`}
                  >
                    Annual (Save 17%)
                  </button>
                </div>

                <div className="inline-flex items-center p-1 rounded-full bg-[#FAF9F6] border border-[#E8E5DF] text-xs">
                  {(["INR", "USD"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        currency === cur ? "bg-[#141413] text-[#FAF9F6]" : "text-[#6B6862]"
                      }`}
                    >
                      {cur === "INR" ? "₹ INR" : "$ USD"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  name: "Starter (Free Pilot)",
                  ...fmt(0, 0),
                  popular: false,
                  cta: "Start Free Pilot",
                  features: [
                    "Up to 3 active events",
                    "5 GB WebP gallery storage",
                    "AI Face Search included",
                    "RAW export scripts (.bat / .command)",
                    "Mementa footer credit",
                  ],
                },
                {
                  name: "Boutique",
                  ...fmt(999, 12),
                  popular: true,
                  cta: "Choose Boutique",
                  features: [
                    "Unlimited wedding events",
                    "100 GB WebP gallery storage",
                    "Studio logo & accent branding",
                    "Printable Venue QR table cards",
                    "Guest web-res delivery toggle",
                    "Studio lead footer",
                  ],
                },
                {
                  name: "Pro Studio",
                  ...fmt(2499, 29),
                  popular: false,
                  cta: "Create Pro Studio",
                  features: [
                    "Unlimited wedding events",
                    "500 GB WebP gallery storage",
                    "Custom domain (gallery.yourstudio.com)",
                    "Zero Mementa branding",
                    "Priority studio support",
                    "Full audit & team controls",
                  ],
                },
              ].map((tier) => (
                <div
                  key={tier.name}
                  className={`p-8 rounded-xl bg-[#FAF9F6]/60 border flex flex-col justify-between space-y-6 ${
                    tier.popular ? "border-[#9a6b4c] ring-1 ring-[#9a6b4c]/30 bg-white" : "border-[#E8E5DF]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#141413] font-medium">
                        {tier.name}
                      </p>
                      {tier.popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#9a6b4c] text-[#FAF9F6] text-[10px] font-medium">
                          Most Popular
                        </span>
                      )}
                    </div>
                    <p className="font-serif text-3xl text-[#141413] tabular-nums">
                      {tier.price}{" "}
                      <span className="text-sm font-sans text-[#6B6862]">{tier.suffix}</span>
                    </p>
                    <ul className="space-y-2.5 pt-2 text-xs text-[#6B6862]">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#141413] shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to="/admin/signup"
                    className={`w-full py-2.5 text-center rounded-full text-xs font-medium transition-colors ${
                      tier.popular
                        ? "bg-[#141413] text-[#FAF9F6] hover:bg-zinc-800"
                        : "border border-[#E8E5DF] bg-white text-[#141413] hover:border-[#141413]"
                    }`}
                  >
                    {tier.cta}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Editorial FAQ */}
        <section id="faq" className="border-t border-[#E8E5DF] bg-[#FAF9F6]">
          <div className="max-w-3xl mx-auto px-6 py-20 space-y-8">
            <div className="text-center">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862] font-medium">
                Questions &amp; Answers
              </p>
              <h2 className="font-serif text-3xl text-[#141413] mt-2">
                Frequently asked.
              </h2>
            </div>

            <div className="divide-y divide-[#E8E5DF] border-t border-b border-[#E8E5DF]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-medium text-[#141413] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#6B6862] shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="text-xs text-[#6B6862] leading-relaxed pt-2.5 pr-6">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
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
            <button
              type="button"
              onClick={() => setGuestModalOpen(true)}
              className="hover:text-[#141413] cursor-pointer"
            >
              Client Access
            </button>
            <Link to="/demo" className="hover:text-[#141413]">
              Live Sample
            </Link>
            <Link to="/admin/login" className="hover:text-[#141413]">
              Studio Sign In
            </Link>
            <Link to="/admin/signup" className="hover:text-[#141413]">
              Create Studio
            </Link>
          </div>
          <span>&copy; {new Date().getFullYear()} Mementa</span>
        </div>
      </footer>

      {/* Guest Access Modal */}
      {guestModalOpen && (
        <div
          onClick={() => setGuestModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E8E5DF] rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl text-[#141413]">Guest Access</h2>
              <button
                type="button"
                onClick={() => setGuestModalOpen(false)}
                className="p-1.5 rounded-full text-[#6B6862] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6B6862]">
              Enter the gallery code or paste the link shared by your photographer.
            </p>
            <form onSubmit={handleOpenGallery} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. ananya-rohan"
                className="w-full px-4 py-2.5 text-sm bg-[#FAF9F6] border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-full hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Open Gallery
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

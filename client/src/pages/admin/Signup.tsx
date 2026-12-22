import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { apiFetch, ApiError, setAdminTokens } from "../../lib/api";

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 50);
}

function getStrength(pw: string): number {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  return score;
}

export default function Signup() {
  const navigate = useNavigate();
  const [studioName, setStudioName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [website, setWebsite] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const slug = toSlug(studioName) || "your-studio";
  const strength = getStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken?: string; refreshToken?: string }>(
        "/admin/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            studioName: studioName.trim(),
            slug,
            name: name.trim(),
            email: email.trim(),
            password,
            website,
          }),
        }
      );
      setAdminTokens(res.accessToken, res.refreshToken);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create studio account");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#FAF9F6] text-[#141413]">
      {/* Left Editorial Panel */}
      <div className="hidden lg:flex relative bg-zinc-900 text-white p-12 flex-col justify-between overflow-hidden">
        <img
          src="/images/auth-wedding.jpg"
          alt="Indian wedding ceremony"
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/40" />
        <Link to="/" className="relative font-serif text-2xl tracking-tight">
          Mementa
        </Link>
        <div className="relative space-y-2 max-w-sm">
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-300">
            Free Pilot
          </p>
          <p className="font-serif text-2xl leading-snug">
            Launch your private wedding proofing studio in under a minute.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md space-y-7">
          <div>
            <Link to="/" className="lg:hidden font-serif text-xl text-[#141413] block mb-6">
              Mementa
            </Link>
            <h1 className="font-serif text-3xl tracking-tight text-[#141413]">
              Create your studio.
            </h1>
            <p className="text-sm text-[#6B6862] mt-1.5">
              Start with 3 free wedding galleries and AI face search.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {error}
              </div>
            )}

            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            <div>
              <label
                htmlFor="signup-studio"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
              >
                Studio Name
              </label>
              <input
                id="signup-studio"
                type="text"
                required
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="Mementa"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
              />
              <p className="text-[11px] text-[#6B6862] mt-1 font-mono">
                gallery.mementa.com/s/{slug}
              </p>
            </div>

            <div>
              <label
                htmlFor="signup-name"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
              >
                Your Name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Vikash Kumar"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
              >
                Work Email
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vikash@mementa.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B6862] hover:text-[#141413] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5 mt-2">
                {[1, 2, 3].map((bar) => (
                  <div
                    key={bar}
                    className={`h-1 rounded-full transition-colors ${
                      strength >= bar ? "bg-[#141413]" : "bg-[#E8E5DF]"
                    }`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 mt-2"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Creating studio..." : "Create Studio Account"}
              {!loading && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E8E5DF] text-xs text-[#6B6862]">
            Already have a studio?{" "}
            <Link to="/admin/login" className="text-[#141413] font-medium hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

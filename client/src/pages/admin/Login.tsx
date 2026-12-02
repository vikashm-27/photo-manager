import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import { apiFetch, ApiError, type AdminUser } from "../../lib/api";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signInWithCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      await apiFetch<{ user: AdminUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await signInWithCredentials(email, password);
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink grid grid-cols-1 lg:grid-cols-2">
      {/* Left Column: Editorial Atelier Showcase */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-hairline bg-bone/70">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-baseline gap-2.5">
            <span className="font-serif text-xl tracking-tight text-ink">
              Praneeth Visuals
            </span>
            <span className="text-[11px] uppercase tracking-[0.2em] text-stone">
              Atelier
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-stone hover:text-ink transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </Link>
        </div>

        <div className="max-w-md space-y-6">
          <div className="aspect-[4/5] max-h-[340px] w-full overflow-hidden rounded-sm border border-hairline bg-alabaster">
            <img
              src="/studio-portrait.jpg"
              alt="Praneeth Visuals editorial wedding portrait"
              className="w-full h-full object-cover object-center"
            />
          </div>

          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.22em] text-bronze font-medium">
              Studio Workspace
            </p>
            <h1 className="font-serif text-3xl xl:text-4xl leading-[1.12] tracking-tight text-ink">
              Curated event galleries,{" "}
              <span className="italic font-normal text-bronze">
                delivered with quiet precision.
              </span>
            </h1>
            <p className="text-sm text-stone leading-relaxed">
              Upload JPEG, PNG, or WebP ceremony folders directly from your
              browser, enforce album selection limits, and export matching
              filenames in one click.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-stone">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-bronze" />
            <span>HttpOnly Cookie Session</span>
          </span>
          <span>&copy; 2026 Praneeth Visuals</span>
        </div>
      </div>

      {/* Right Column: Minimalist Sign-In Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="w-full max-w-sm mx-auto space-y-8">
          <div className="lg:hidden flex items-center justify-between pb-4 border-b border-hairline">
            <Link to="/" className="font-serif text-lg text-ink">
              Praneeth Visuals
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-stone hover:text-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.2em] text-stone">
              Admin Access
            </p>
            <h2 className="font-serif text-3xl tracking-tight text-ink">
              Sign in to Studio
            </h2>
            <p className="text-sm text-stone">
              Manage client events, ceremony uploads, and album selections.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs uppercase tracking-[0.12em] text-stone mb-2"
              >
                Studio Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="studio@praneethvisuals.com"
                className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-hairline rounded-sm text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs uppercase tracking-[0.12em] text-stone mb-2"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-transparent border border-hairline rounded-sm text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-ink transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 text-sm font-medium bg-ink text-alabaster hover:bg-ink/90 disabled:opacity-50 transition-colors rounded-sm"
            >
              {loading ? "Signing in..." : "Enter Studio"}
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  const devEmail = "admin@yourdomain.com";
                  const devPassword = "ChangeMe123!";
                  setEmail(devEmail);
                  setPassword(devPassword);
                  void signInWithCredentials(devEmail, devPassword);
                }}
                className="w-full py-2 text-xs text-stone hover:text-ink underline underline-offset-4 transition-colors"
              >
                Fill &amp; sign in with local dev admin
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

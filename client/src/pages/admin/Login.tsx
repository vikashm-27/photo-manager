import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { apiFetch, ApiError, setAdminTokens, type AdminUser } from "../../lib/api";

function getSafeRedirect(fromParam: string | null): string {
  if (fromParam && fromParam.startsWith("/admin") && !fromParam.startsWith("//")) {
    return fromParam;
  }
  return "/admin";
}

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get("from"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requires2FA, setRequires2FA] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    apiFetch<{ user: AdminUser }>("/admin/auth/me")
      .then(() => navigate("/admin", { replace: true }))
      .catch(() => {});
  }, [navigate]);

  async function handleForgotPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setForgotSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send reset link.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        user?: AdminUser;
        requires2FA?: boolean;
        accessToken?: string;
        refreshToken?: string;
      }>(
        "/admin/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            ...(requires2FA ? { totpCode: totpCode.trim() } : {}),
          }),
        }
      );

      if (res.requires2FA) {
        setRequires2FA(true);
        return;
      }

      setAdminTokens(res.accessToken, res.refreshToken);
      const target =
        res.user?.role === "super_admin" && !searchParams.get("from")
          ? "/super-admin"
          : redirectTo;
      navigate(target, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 429 || err.status === 423)) {
        setError("Too many attempts. Please try again in 15 minutes.");
      } else if (err instanceof ApiError && err.status === 401) {
        setError(requires2FA ? "Invalid 6-digit authenticator code." : "Invalid email or password.");
      } else {
        setError(err instanceof ApiError ? err.message : "Unable to sign in");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#FAF9F6] text-[#141413]">
      {/* Left Editorial Panel (Desktop) */}
      <div className="hidden lg:flex relative bg-zinc-900 text-white p-12 flex-col justify-between overflow-hidden">
        <img
          src="/images/hero-wedding.jpg"
          alt="Indian wedding celebration"
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/40" />
        <Link to="/" className="relative font-serif text-2xl tracking-tight">
          Mementa
        </Link>
        <div className="relative space-y-2 max-w-sm">
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-300">
            Studio Workspace
          </p>
          <p className="font-serif text-2xl leading-snug">
            Curate, proof, and deliver timeless wedding galleries.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md space-y-8">
          <div>
            <Link to="/" className="lg:hidden font-serif text-xl text-[#141413] block mb-6">
              Mementa
            </Link>
            <h1 className="font-serif text-3xl tracking-tight text-[#141413]">
              {requires2FA ? "Two-factor verification." : "Welcome back."}
            </h1>
            <p className="text-sm text-[#6B6862] mt-1.5">
              {requires2FA
                ? "Enter the 6-digit code from your authenticator app."
                : "Sign in to manage your studio galleries."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {error}
              </div>
            )}

            {!requires2FA ? (
              <>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
                  >
                    Work Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="studio@mementa.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413] transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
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
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413] transition-colors"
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
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="login-totp"
                  className="block text-[11px] uppercase tracking-[0.14em] text-[#6B6862] font-medium mb-1.5"
                >
                  Authenticator Code
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="w-full px-4 py-3 text-center text-lg tracking-[0.35em] font-mono bg-white border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setForgotSent(false);
                  setForgotMode((m) => !m);
                }}
                className="text-xs text-[#6B6862] hover:text-[#141413] transition-colors cursor-pointer"
              >
                {forgotMode ? "← Back to sign in" : "Forgot password?"}
              </button>
            </div>

            {forgotMode ? (
              <div className="space-y-4">
                {forgotSent ? (
                  <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                    If an account exists for that email, a password reset link has been sent.
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={loading || !email.trim()}
                    onClick={(e) => void handleForgotPassword(e)}
                    className="w-full py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {loading ? "Sending..." : "Send Reset Link"}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {loading ? "Signing in..." : requires2FA ? "Verify Code" : "Sign In"}
                {!loading && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
          </form>

          <div className="pt-4 border-t border-[#E8E5DF] flex flex-col gap-2 text-xs text-[#6B6862]">
            <span>
              New studio?{" "}
              <Link to="/admin/signup" className="text-[#141413] font-medium hover:underline">
                Create an account
              </Link>
            </span>
            <Link to="/" className="hover:text-[#141413] transition-colors">
              ← Looking for a client gallery?
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

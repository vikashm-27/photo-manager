import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { apiFetch, ApiError } from "../../lib/api";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError("Reset token is missing from the link.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-alabaster text-ink px-6 py-12">
      <div className="w-full max-w-md space-y-6 bg-alabaster border border-hairline rounded-sm p-8">
        <div>
          <Link to="/" className="font-serif text-xl text-ink block mb-5">
            Mementa
          </Link>
          <h1 className="font-serif text-3xl tracking-tight text-ink">
            Reset password.
          </h1>
          <p className="text-sm text-stone mt-1.5">
            Choose a strong new password for your studio account.
          </p>
        </div>

        {done ? (
          <div className="space-y-4">
            <div className="text-xs text-sage bg-sage/10 border border-sage/25 rounded-sm px-3.5 py-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Your password has been updated. All old sessions were signed out.</span>
            </div>
            <Link
              to="/login"
              className="w-full py-2.5 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-full hover:bg-ink/90 transition-colors inline-flex items-center justify-center gap-2"
            >
              Back to Sign In
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-sm px-3.5 py-2.5">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="reset-pw"
                className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="reset-pw"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-bone/40 border border-hairline rounded-sm focus:outline-none focus:border-ink transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone hover:text-ink cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-pw-confirm"
                className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="reset-pw-confirm"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm bg-bone/40 border border-hairline rounded-sm focus:outline-none focus:border-ink transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-full hover:bg-ink/90 disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Updating..." : "Update Password"}
            </button>

            <div className="pt-2 text-center text-xs text-stone">
              <Link to="/login" className="hover:text-ink transition-colors">
                ← Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

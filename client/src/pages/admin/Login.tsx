import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Camera } from "lucide-react";
import { apiFetch, ApiError, type AdminUser } from "../../lib/api";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch<{ user: AdminUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-9">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-stone-200 bg-white mb-5 shadow-2xs">
            <Camera className="w-5 h-5 text-zinc-800" strokeWidth={1.4} />
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-400 font-medium">
            Photographer Portal
          </p>
          <h1 className="font-serif text-3xl tracking-tight text-zinc-900 mt-1.5">
            Studio Workspace
          </h1>
          <p className="text-sm text-zinc-500 mt-1.5">
            Sign in to curate and deliver client galleries
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-stone-200/90 rounded-xl p-7 space-y-5 shadow-sm"
        >
          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-email"
              className="block text-[11px] uppercase tracking-[0.14em] text-zinc-500 font-medium mb-1.5"
            >
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@yourdomain.com"
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-lg bg-[#FAF9F6]/50 text-zinc-900 focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-[11px] uppercase tracking-[0.14em] text-zinc-500 font-medium mb-1.5"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-lg bg-[#FAF9F6]/50 text-zinc-900 focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-zinc-900 text-white text-xs font-medium tracking-wider uppercase rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}

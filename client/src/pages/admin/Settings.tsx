import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Palette, Upload } from "lucide-react";
import { apiFetch, ApiError, clearAdminTokens, MEDIA_BASE } from "../../lib/api";

interface StudioProfile {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
  logoUrl: string | null;
  brandColor: string;
  plan: "trial" | "starter" | "pro";
  storageUsedBytes: number;
  storageLimitBytes: number;
  eventLimit: number;
}

export default function Settings() {
  const navigate = useNavigate();
  const [studio, setStudio] = useState<StudioProfile | null>(null);
  const [name, setName] = useState("");
  const [brandColor, setBrandColor] = useState("#18181b");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ studio: StudioProfile }>("/admin/events/studio")
      .then((res) => {
        setStudio(res.studio);
        setName(res.studio.name);
        setBrandColor(res.studio.brandColor || "#18181b");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          navigate("/login", { replace: true });
        }
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const res = await apiFetch<{ studio: StudioProfile }>("/admin/events/studio", {
        method: "PATCH",
        body: JSON.stringify({ name, brandColor }),
      });
      setStudio(res.studio);
      setSavedMsg("Studio settings saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoUpload(file: File) {
    setError(null);
    try {
      const { uploadUrl, key } = await apiFetch<{ uploadUrl: string; key: string }>(
        "/admin/events/studio/logo-presign",
        { method: "POST" }
      );
      await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: file,
      });
      const logoUrl = MEDIA_BASE ? `${MEDIA_BASE}/${key}` : key;
      const res = await apiFetch<{ studio: StudioProfile }>("/admin/events/studio", {
        method: "PATCH",
        body: JSON.stringify({ logoUrl }),
      });
      setStudio(res.studio);
      setSavedMsg("Studio logo updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to upload logo");
    }
  }

  if (loading || !studio) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-sm text-zinc-400">
        Loading studio settings...
      </div>
    );
  }

  const usedMb = (studio.storageUsedBytes / (1024 * 1024)).toFixed(1);
  const limitGb = (studio.storageLimitBytes / (1024 * 1024 * 1024)).toFixed(1);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="bg-zinc-950/85 backdrop-blur-xl border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center gap-3.5">
          <Link
            to="/admin"
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-bold text-lg text-white">Studio Settings</h1>
            <p className="text-xs text-zinc-400">
              Branding, subdomain, and storage quota ({usedMb} MB / {limitGb} GB)
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <form
          onSubmit={handleSave}
          className="bg-zinc-900/80 border border-white/10 rounded-2xl p-6 space-y-5"
        >
          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-1.5">
              Studio Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-white/10 rounded-xl bg-zinc-950 text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-1.5">
              Studio Subdomain Preview
            </label>
            <div className="px-3.5 py-2.5 text-xs font-mono border border-white/10 rounded-xl bg-zinc-950/60 text-indigo-300">
              https://{studio.slug}.mementa.com
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-1.5">
                Accent Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-white/10 bg-zinc-950 cursor-pointer"
                />
                <span className="text-xs font-mono text-zinc-300 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-zinc-500" />
                  {brandColor}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-1.5">
                Studio Logo (WebP / PNG)
              </label>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-zinc-950 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/webp,image/png,image/jpeg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleLogoUpload(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={async () => {
                await apiFetch("/admin/auth/logout-all", { method: "POST" }).catch(() => undefined);
                clearAdminTokens();
                navigate("/login", { replace: true });
              }}
              className="px-4 py-2 border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs font-medium rounded-xl hover:bg-rose-500/20 cursor-pointer"
            >
              Log out all devices
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-white text-zinc-950 text-xs font-semibold rounded-xl hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

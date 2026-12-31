import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { ArrowLeft, CheckCircle2, LogOut, Palette, ShieldCheck, Upload } from "lucide-react";
import {
  apiFetch,
  ApiError,
  clearAdminTokens,
  MEDIA_BASE,
} from "../../lib/api";
import { BRAND } from "../../config/brand";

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
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpLoading, setTotpLoading] = useState(false);
  const [totpEnabled, setTotpEnabled] = useState(false);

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
        } else {
          setError(err instanceof ApiError ? err.message : "Failed to load studio settings");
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
        headers: { "Content-Type": file.type || "image/webp" },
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

  async function handleSetup2fa() {
    setError(null);
    setTotpLoading(true);
    try {
      const res = await apiFetch<{ otpauthUrl: string; secret: string }>(
        "/admin/auth/2fa/setup",
        { method: "POST" }
      );
      const qr = await QRCode.toDataURL(res.otpauthUrl, { width: 180, margin: 1 });
      setTotpQrDataUrl(qr);
      setTotpSecret(res.secret);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to start 2FA setup");
    } finally {
      setTotpLoading(false);
    }
  }

  async function handleVerify2fa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setTotpLoading(true);
    try {
      await apiFetch("/admin/auth/2fa/verify", {
        method: "POST",
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      setTotpEnabled(true);
      setTotpQrDataUrl(null);
      setTotpSecret(null);
      setTotpCode("");
      setSavedMsg("2FA enabled successfully.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid 2FA code");
    } finally {
      setTotpLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-alabaster flex items-center justify-center text-xs text-stone">
        Loading studio settings...
      </div>
    );
  }

  if (!studio) {
    return (
      <div className="min-h-screen bg-alabaster flex flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-red-700">{error || "Could not load studio settings."}</p>
        <Link to="/admin" className="text-xs text-ink underline underline-offset-4">
          Back to Workspace
        </Link>
      </div>
    );
  }

  const usedMb = (studio.storageUsedBytes / (1024 * 1024)).toFixed(1);
  const limitGb = (studio.storageLimitBytes / (1024 * 1024 * 1024)).toFixed(1);
  const usedPct =
    studio.storageLimitBytes > 0
      ? Math.min(100, Math.round((studio.storageUsedBytes / studio.storageLimitBytes) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      <header className="bg-alabaster/90 backdrop-blur-md border-b border-hairline sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/admin"
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors shrink-0"
              title="Back to Workspace"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-xl text-ink truncate">
                Studio Settings
              </h1>
              <p className="text-[11px] text-stone tabular-nums truncate">
                Branding, domain &amp; storage ({usedMb} MB / {limitGb} GB)
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase tracking-wider bg-bone border border-hairline text-ink shrink-0">
            {studio.plan}
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Storage Overview */}
        <div className="bg-bone/50 border border-hairline rounded-sm p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="uppercase tracking-[0.14em] text-[10px] text-stone font-medium">
              Storage Usage
            </span>
            <span className="font-mono text-ink tabular-nums">
              {usedMb} MB / {limitGb} GB ({usedPct}%)
            </span>
          </div>
          <div className="w-full h-1.5 bg-hairline rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                usedPct >= 90 ? "bg-red-700" : "bg-bronze"
              }`}
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <p className="text-[11px] text-stone">
            Event slots limit: <span className="font-mono text-ink">{studio.eventLimit}</span> active events.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-alabaster border border-hairline rounded-sm p-6 space-y-5"
        >
          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-sm px-3.5 py-2.5">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="text-xs text-sage bg-sage/10 border border-sage/25 rounded-sm px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
              Studio Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-bone/40 text-ink focus:outline-none focus:border-ink transition-colors"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
              Studio Domain Preview
            </label>
            <div className="px-3.5 py-2.5 text-xs font-mono border border-hairline rounded-sm bg-bone/60 text-stone">
              {studio.customDomain
                ? `https://${studio.customDomain}`
                : `https://${studio.slug}.${BRAND.rootDomain}`}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                Accent Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-10 h-10 rounded-sm border border-hairline bg-bone cursor-pointer"
                />
                <span className="text-xs font-mono text-ink flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-bronze" />
                  {brandColor}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                Studio Logo (WebP / PNG)
              </label>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm border border-hairline bg-bone/60 text-xs font-medium text-ink hover:border-ink/40 transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-bronze" />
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

          <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={async () => {
                await apiFetch("/admin/auth/logout-all", { method: "POST" }).catch(() => undefined);
                clearAdminTokens();
                navigate("/login", { replace: true });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-red-200 bg-red-50 text-red-700 text-xs font-medium rounded-sm hover:bg-red-100 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log out all devices
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-sm hover:bg-ink/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>

        {/* Two-Factor Authentication (2FA) */}
        <div className="bg-alabaster border border-hairline rounded-sm p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sage" />
              <div>
                <h2 className="font-serif text-base text-ink">
                  Two-Factor Authentication (2FA)
                </h2>
                <p className="text-xs text-stone">
                  Required for Super Admin access using Google Authenticator or Authy.
                </p>
              </div>
            </div>
            {!totpQrDataUrl && !totpEnabled && (
              <button
                type="button"
                disabled={totpLoading}
                onClick={() => void handleSetup2fa()}
                className="px-4 py-2 bg-ink text-alabaster text-xs font-medium rounded-sm hover:bg-ink/90 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {totpLoading ? "Starting..." : "Enable 2FA"}
              </button>
            )}
            {totpEnabled && (
              <span className="text-xs text-sage font-medium">Enabled</span>
            )}
          </div>

          {totpQrDataUrl && (
            <form
              onSubmit={handleVerify2fa}
              className="pt-4 border-t border-hairline flex flex-col sm:flex-row items-start sm:items-center gap-5"
            >
              <img
                src={totpQrDataUrl}
                alt="2FA QR Code"
                className="w-36 h-36 rounded-sm border border-hairline bg-white p-1.5 shrink-0"
              />
              <div className="space-y-3 flex-1 w-full">
                <p className="text-xs text-stone">
                  Scan this QR code in your authenticator app, or enter secret:{" "}
                  <code className="px-1.5 py-0.5 rounded-sm bg-bone font-mono text-[11px] text-ink">
                    {totpSecret}
                  </code>
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="w-36 px-3 py-2 text-xs font-mono border border-hairline rounded-sm bg-bone/40 text-ink focus:outline-none focus:border-ink"
                  />
                  <button
                    type="submit"
                    disabled={totpLoading || totpCode.trim().length < 6}
                    className="px-4 py-2 bg-ink text-alabaster text-xs font-medium rounded-sm hover:bg-ink/90 disabled:opacity-50 cursor-pointer"
                  >
                    {totpLoading ? "Verifying..." : "Verify & Enable"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

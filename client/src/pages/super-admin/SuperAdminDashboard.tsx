import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import {
  Activity,
  Building2,
  Calendar,
  HardDrive,
  Heart,
  Image as ImageIcon,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import {
  apiFetch,
  ApiError,
  clearAdminTokens,
  getAdminRefreshToken,
} from "../../lib/api";

interface OverviewKpis {
  totalStudios: number;
  totalUsers: number;
  totalEvents: number;
  totalPhotos: number;
  totalSelections: number;
  totalStorageUsedBytes: number;
  totalStorageLimitBytes: number;
  activeSessionsCount: number;
  eventsByStatus: Record<string, number>;
}

interface StudioRow {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
  brandColor: string;
  plan: "trial" | "starter" | "pro";
  storageUsedBytes: number;
  storageLimitBytes: number;
  eventLimit: number;
  tokenVersion: number;
  createdAt: string;
  userCount: number;
  eventCount: number;
  photoCount: number;
  selectionCount: number;
  ownerName: string | null;
  ownerEmail: string | null;
}

interface UserRow {
  id: string;
  studioId: string | null;
  studioName: string | null;
  studioSlug: string | null;
  name: string;
  email: string;
  role: "admin" | "staff" | "super_admin";
  totpEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

interface EventRow {
  id: string;
  studioId: string | null;
  studioName: string | null;
  studioSlug: string | null;
  slug: string;
  name: string;
  clientName: string;
  eventDate: string | null;
  selectionLimit: number;
  watermarkEnabled: boolean;
  status: "draft" | "ready" | "submitted" | "locked";
  expiresAt: string | null;
  createdAt: string;
  photoCount: number;
  selectionCount: number;
}

interface AuditLogRow {
  id: string;
  studioId: string | null;
  studioName: string | null;
  eventId: string | null;
  actorType: string;
  actorId: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

interface PlatformSettingsData {
  signupsEnabled: boolean;
  maintenanceMode: boolean;
  announcementBanner: string | null;
  announcementEnabled: boolean;
  defaultStorageLimitBytes: number;
  defaultEventLimit: number;
  faceSearchGloballyEnabled: boolean;
  updatedAt: string;
}

interface EnvStatus {
  superAdminEmailConfigured: boolean;
  require2fa: boolean;
  resendConfigured: boolean;
  razorpayConfigured: boolean;
}

type TabKey = "overview" | "studios" | "users" | "events" | "activity" | "settings";

const PLAN_PRESETS: Record<
  "trial" | "starter" | "pro",
  { label: string; eventLimit: number; storageLimitGb: number }
> = {
  trial: { label: "Trial", eventLimit: 3, storageLimitGb: 5 },
  starter: { label: "Starter", eventLimit: 15, storageLimitGb: 50 },
  pro: { label: "Pro", eventLimit: 100, storageLimitGb: 250 },
};

const STATUS_BADGES: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700 border-zinc-200",
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  submitted: "bg-amber-50 text-amber-800 border-amber-200",
  locked: "bg-red-50 text-red-700 border-red-200",
};

const PLAN_BADGES: Record<string, string> = {
  trial: "bg-zinc-100 text-zinc-700 border-zinc-200",
  starter: "bg-stone-100 text-stone-800 border-stone-300",
  pro: "bg-[#141413] text-[#FAF9F6] border-[#141413]",
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [kpis, setKpis] = useState<OverviewKpis | null>(null);
  const [studios, setStudios] = useState<StudioRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);

  const [studioSearch, setStudioSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [eventSearch, setEventSearch] = useState("");
  const [eventStatusFilter, setEventStatusFilter] = useState("all");
  const [logActionFilter, setLogActionFilter] = useState("all");

  // Edit Studio Modal
  const [editingStudio, setEditingStudio] = useState<StudioRow | null>(null);
  const [studioForm, setStudioForm] = useState({
    name: "",
    plan: "trial" as "trial" | "starter" | "pro",
    eventLimit: 3,
    storageLimitGb: 5,
    customDomain: "",
    brandColor: "#18181b",
  });
  const [savingStudio, setSavingStudio] = useState(false);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Edit Event Modal
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);
  const [eventForm, setEventForm] = useState({
    name: "",
    status: "draft" as "draft" | "ready" | "submitted" | "locked",
    selectionLimit: 450,
    expiresAt: "",
  });
  const [savingEvent, setSavingEvent] = useState(false);

  // Platform Settings state
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsData | null>(null);
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null);
  const [settingsForm, setSettingsForm] = useState({
    signupsEnabled: true,
    maintenanceMode: false,
    announcementBanner: "",
    announcementEnabled: false,
    defaultStorageLimitGb: 5,
    defaultEventLimit: 3,
    faceSearchGloballyEnabled: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Owner 2FA state
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpLoading, setTotpLoading] = useState(false);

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
      showToast("2FA enabled successfully");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid 2FA code");
    } finally {
      setTotpLoading(false);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setError(null);
      try {
        const [ov, st, us, ev, lg, ps] = await Promise.all([
          apiFetch<{ kpis: OverviewKpis; auditLogs: AuditLogRow[] }>(
            "/super-admin/overview"
          ),
          apiFetch<{ studios: StudioRow[] }>("/super-admin/studios"),
          apiFetch<{ users: UserRow[] }>("/super-admin/users"),
          apiFetch<{ events: EventRow[] }>("/super-admin/events"),
          apiFetch<{ auditLogs: AuditLogRow[] }>("/super-admin/audit-logs?limit=150"),
          apiFetch<{ settings: PlatformSettingsData; envStatus: EnvStatus }>(
            "/super-admin/settings"
          ),
        ]);
        setKpis(ov.kpis);
        setStudios(st.studios);
        setUsers(us.users);
        setEvents(ev.events);
        setLogs(lg.auditLogs);
        setPlatformSettings(ps.settings);
        setEnvStatus(ps.envStatus);
        setSettingsForm({
          signupsEnabled: ps.settings.signupsEnabled,
          maintenanceMode: ps.settings.maintenanceMode,
          announcementBanner: ps.settings.announcementBanner || "",
          announcementEnabled: ps.settings.announcementEnabled,
          defaultStorageLimitGb: Number(
            (ps.settings.defaultStorageLimitBytes / (1024 * 1024 * 1024)).toFixed(2)
          ),
          defaultEventLimit: ps.settings.defaultEventLimit,
          faceSearchGloballyEnabled: ps.settings.faceSearchGloballyEnabled,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          navigate("/login", { replace: true });
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load Super Admin console"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleLogout() {
    const refreshToken = getAdminRefreshToken();
    await apiFetch("/auth/logout", {
      method: "POST",
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    }).catch(() => undefined);
    clearAdminTokens();
    navigate("/login", { replace: true });
  }

  function openEditStudio(s: StudioRow) {
    setEditingStudio(s);
    setStudioForm({
      name: s.name,
      plan: s.plan,
      eventLimit: s.eventLimit,
      storageLimitGb: Number((s.storageLimitBytes / (1024 * 1024 * 1024)).toFixed(2)),
      customDomain: s.customDomain || "",
      brandColor: s.brandColor || "#18181b",
    });
    setShowDeleteConfirm(false);
    setDeleteConfirmSlug("");
  }

  async function handleSaveStudio(e: FormEvent) {
    e.preventDefault();
    if (!editingStudio) return;
    setSavingStudio(true);
    try {
      await apiFetch(`/super-admin/studios/${editingStudio.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: studioForm.name.trim(),
          plan: studioForm.plan,
          eventLimit: Number(studioForm.eventLimit),
          storageLimitGb: Number(studioForm.storageLimitGb),
          customDomain: studioForm.customDomain.trim() || null,
          brandColor: studioForm.brandColor.trim(),
        }),
      });
      setEditingStudio(null);
      showToast(`Updated ${studioForm.name.trim()}`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update studio");
    } finally {
      setSavingStudio(false);
    }
  }

  async function handleRevokeStudioSessions(studio: StudioRow) {
    try {
      await apiFetch(`/super-admin/studios/${studio.id}/revoke-sessions`, {
        method: "POST",
      });
      showToast(`Revoked all active sessions for ${studio.name}`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to revoke sessions");
    }
  }

  async function handleDeleteStudio(studio: StudioRow) {
    if (deleteConfirmSlug.trim() !== studio.slug) return;
    try {
      await apiFetch(`/super-admin/studios/${studio.id}`, { method: "DELETE" });
      setEditingStudio(null);
      showToast(`Deleted studio "${studio.name}"`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete studio");
    }
  }

  async function handleUnlockUser(u: UserRow) {
    try {
      await apiFetch(`/super-admin/users/${u.id}/unlock`, { method: "PATCH" });
      showToast(`Unlocked ${u.email}`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to unlock user");
    }
  }

  function openEditEvent(ev: EventRow) {
    setEditingEvent(ev);
    setEventForm({
      name: ev.name,
      status: ev.status,
      selectionLimit: ev.selectionLimit,
      expiresAt: ev.expiresAt ? new Date(ev.expiresAt).toISOString().slice(0, 10) : "",
    });
  }

  async function handleSaveEvent(e: FormEvent) {
    e.preventDefault();
    if (!editingEvent) return;
    setSavingEvent(true);
    try {
      await apiFetch(`/super-admin/events/${editingEvent.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: eventForm.name.trim(),
          status: eventForm.status,
          selectionLimit: Number(eventForm.selectionLimit),
          expiresAt: eventForm.expiresAt
            ? new Date(`${eventForm.expiresAt}T23:59:59.000Z`).toISOString()
            : null,
        }),
      });
      setEditingEvent(null);
      showToast(`Updated event "${eventForm.name.trim()}"`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update event");
    } finally {
      setSavingEvent(false);
    }
  }

  const filteredStudios = useMemo(() => {
    const q = studioSearch.trim().toLowerCase();
    if (!q) return studios;
    return studios.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        (s.ownerEmail || "").toLowerCase().includes(q) ||
        (s.customDomain || "").toLowerCase().includes(q)
    );
  }, [studios, studioSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.studioName || "").toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (eventStatusFilter !== "all" && ev.status !== eventStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.clientName.toLowerCase().includes(q) ||
        ev.slug.toLowerCase().includes(q) ||
        (ev.studioName || "").toLowerCase().includes(q)
      );
    });
  }, [events, eventSearch, eventStatusFilter]);

  const actionOptions = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.action))).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (logActionFilter === "all") return logs;
    return logs.filter((l) => l.action === logActionFilter);
  }, [logs, logActionFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-xs text-[#6B6862]">
        Loading Super Admin Console...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E8E5DF]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center" aria-label="Mementa">
              <img
                src="/mementa-logo.png"
                alt="Mementa"
                className="h-6 w-auto mix-blend-multiply"
              />
            </Link>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#141413] text-[#FAF9F6] text-[10px] uppercase tracking-[0.14em] font-medium">
              <Shield className="w-3 h-3" />
              Super Admin
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#6B6862] hover:text-[#141413] border border-[#E8E5DF] bg-white rounded-full transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              to="/admin"
              className="px-3 py-1.5 text-xs font-medium text-[#6B6862] hover:text-[#141413] border border-[#E8E5DF] bg-white rounded-full transition-colors"
            >
              Workspace
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="p-2 rounded-full text-[#6B6862] hover:text-[#141413] border border-transparent hover:border-[#E8E5DF] hover:bg-white transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-8">
        {/* Title */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B6862]">
              Platform Control
            </p>
            <h1 className="font-serif text-3xl tracking-tight text-[#141413]">
              Mementa Overview
            </h1>
          </div>
          {kpis && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#6B6862]">
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E8E5DF]">
                Draft: {kpis.eventsByStatus.draft ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E8E5DF]">
                Ready: {kpis.eventsByStatus.ready ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E8E5DF]">
                Submitted: {kpis.eventsByStatus.submitted ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E8E5DF]">
                Locked: {kpis.eventsByStatus.locked ?? 0}
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-full bg-[#141413] text-[#FAF9F6] text-xs font-medium shadow-lg">
            {toast}
          </div>
        )}

        {platformSettings &&
          (platformSettings.maintenanceMode || !platformSettings.signupsEnabled) && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">
                {platformSettings.maintenanceMode && "Maintenance Mode is ON. "}
                {!platformSettings.signupsEnabled && "New Studio Signups are PAUSED."}
              </div>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className="underline underline-offset-2 font-medium cursor-pointer"
              >
                Manage in Settings
              </button>
            </div>
          )}

        {/* KPI Cards */}
        {kpis && (
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Studios", value: kpis.totalStudios, icon: Building2 },
              { label: "Users", value: kpis.totalUsers, icon: Users },
              { label: "Events", value: kpis.totalEvents, icon: Calendar },
              { label: "Photos", value: kpis.totalPhotos.toLocaleString(), icon: ImageIcon },
              { label: "Selections", value: kpis.totalSelections.toLocaleString(), icon: Heart },
              {
                label: "Storage Used",
                value: formatBytes(kpis.totalStorageUsedBytes),
                sub: `/ ${formatBytes(kpis.totalStorageLimitBytes)}`,
                icon: HardDrive,
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="bg-white border border-[#E8E5DF] rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-[#6B6862]">
                    <span className="text-[11px] uppercase tracking-[0.14em] font-medium">
                      {stat.label}
                    </span>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="font-mono text-xl font-medium text-[#141413]">
                    {stat.value}
                  </div>
                  {stat.sub && (
                    <div className="text-[10px] font-mono text-[#6B6862]">
                      {stat.sub}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Tabs */}
        <div className="border-b border-[#E8E5DF] flex items-center gap-1 overflow-x-auto">
          {(
            [
              { key: "overview", label: "Overview", icon: Activity },
              { key: "studios", label: `Studios (${studios.length})`, icon: Building2 },
              { key: "users", label: `Users (${users.length})`, icon: Users },
              { key: "events", label: `Events (${events.length})`, icon: Calendar },
              { key: "activity", label: `Activity (${logs.length})`, icon: ShieldCheck },
              { key: "settings", label: "Settings", icon: SettingsIcon },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "border-[#141413] text-[#141413]"
                    : "border-transparent text-[#6B6862] hover:text-[#141413]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* OVERVIEW TAB */}
        {tab === "overview" && (
          <div className="grid lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#E8E5DF] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E8E5DF] flex items-center justify-between">
                <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#141413]">
                  Recent Studios
                </h2>
                <button
                  onClick={() => setTab("studios")}
                  className="text-xs text-[#6B6862] hover:text-[#141413] cursor-pointer"
                >
                  View all →
                </button>
              </div>
              <div className="divide-y divide-[#E8E5DF]">
                {studios.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#141413] truncate">{s.name}</div>
                      <div className="text-[11px] font-mono text-[#6B6862] truncate">
                        {s.ownerEmail || s.slug} · {s.eventCount} events · {s.photoCount} photos
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${PLAN_BADGES[s.plan] || PLAN_BADGES.trial}`}
                      >
                        {s.plan}
                      </span>
                      <button
                        onClick={() => openEditStudio(s)}
                        className="p-1.5 rounded-md text-[#6B6862] hover:text-[#141413] hover:bg-[#FAF9F6] cursor-pointer"
                        title="Edit studio limits"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {studios.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#6B6862]">No studios yet.</div>
                )}
              </div>
            </section>

            <section className="bg-white border border-[#E8E5DF] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E8E5DF] flex items-center justify-between">
                <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#141413]">
                  Recent Activity
                </h2>
                <button
                  onClick={() => setTab("activity")}
                  className="text-xs text-[#6B6862] hover:text-[#141413] cursor-pointer"
                >
                  View all →
                </button>
              </div>
              <div className="divide-y divide-[#E8E5DF]">
                {logs.slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E8E5DF] text-[#141413]">
                        {log.action}
                      </span>
                      <span className="ml-2 text-[#6B6862] text-[11px]">
                        {log.studioName || log.actorType}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#6B6862] shrink-0">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
                {logs.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#6B6862]">
                    No audit activity recorded yet.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* STUDIOS TAB */}
        {tab === "studios" && (
          <section className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#6B6862] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studioSearch}
                onChange={(e) => setStudioSearch(e.target.value)}
                placeholder="Search studio, slug, or owner email..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="bg-white border border-[#E8E5DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead>
                  <tr className="border-b border-[#E8E5DF] bg-[#FAF9F6] text-[10px] uppercase tracking-[0.14em] text-[#6B6862]">
                    <th className="py-3 px-4">Studio</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Users</th>
                    <th className="py-3 px-4">Events / Limit</th>
                    <th className="py-3 px-4">Photos</th>
                    <th className="py-3 px-4">Storage</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E5DF]">
                  {filteredStudios.map((s) => {
                    const pct =
                      s.storageLimitBytes > 0
                        ? Math.min(100, Math.round((s.storageUsedBytes / s.storageLimitBytes) * 100))
                        : 0;
                    return (
                      <tr key={s.id} className="hover:bg-[#FAF9F6]/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#141413]">{s.name}</div>
                          <div className="text-[11px] font-mono text-[#6B6862]">
                            {s.ownerEmail || "—"} · {s.customDomain || `${s.slug}.mementa.com`}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${PLAN_BADGES[s.plan] || PLAN_BADGES.trial}`}
                          >
                            {s.plan}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono">{s.userCount}</td>
                        <td className="py-3 px-4 font-mono">
                          {s.eventCount} / {s.eventLimit}
                        </td>
                        <td className="py-3 px-4 font-mono">{s.photoCount.toLocaleString()}</td>
                        <td className="py-3 px-4 w-44">
                          <div className="text-[11px] font-mono text-[#141413]">
                            {formatBytes(s.storageUsedBytes)} / {formatBytes(s.storageLimitBytes)}
                          </div>
                          <div className="w-full h-1.5 bg-[#E8E5DF] rounded-full mt-1 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${pct >= 90 ? "bg-red-600" : "bg-[#141413]"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#6B6862]">
                          {formatDate(s.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openEditStudio(s)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E8E5DF] bg-white hover:bg-[#141413] hover:text-[#FAF9F6] text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Customize
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredStudios.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-[#6B6862]">
                        No matching studios found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* USERS TAB */}
        {tab === "users" && (
          <section className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#6B6862] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, or studio..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="bg-white border border-[#E8E5DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E8E5DF] bg-[#FAF9F6] text-[10px] uppercase tracking-[0.14em] text-[#6B6862]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Studio</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">2FA</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E5DF]">
                  {filteredUsers.map((u) => {
                    const isLocked =
                      u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now();
                    return (
                      <tr key={u.id} className="hover:bg-[#FAF9F6]/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#141413]">{u.name}</div>
                          <div className="text-[11px] font-mono text-[#6B6862]">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 text-[#141413]">{u.studioName || "—"}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${
                              u.role === "super_admin"
                                ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                                : "bg-[#FAF9F6] text-[#141413] border-[#E8E5DF]"
                            }`}
                          >
                            {u.role.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px]">
                          {u.totpEnabled ? "Enabled" : "Off"}
                        </td>
                        <td className="py-3 px-4">
                          {isLocked ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-50 text-red-700 border border-red-200">
                              Locked
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#6B6862]">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isLocked ? (
                            <button
                              onClick={() => handleUnlockUser(u)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E8E5DF] bg-white hover:bg-[#141413] hover:text-[#FAF9F6] text-[11px] font-medium cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" />
                              Unlock
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#6B6862]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#6B6862]">
                        No matching users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* EVENTS TAB */}
        {tab === "events" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#6B6862] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Search event, client, slug, or studio..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
                />
              </div>
              <select
                value={eventStatusFilter}
                onChange={(e) => setEventStatusFilter(e.target.value)}
                className="px-4 py-2 text-xs bg-white border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="ready">Ready</option>
                <option value="submitted">Submitted</option>
                <option value="locked">Locked</option>
              </select>
            </div>

            <div className="bg-white border border-[#E8E5DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead>
                  <tr className="border-b border-[#E8E5DF] bg-[#FAF9F6] text-[10px] uppercase tracking-[0.14em] text-[#6B6862]">
                    <th className="py-3 px-4">Event / Client</th>
                    <th className="py-3 px-4">Studio</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Photos</th>
                    <th className="py-3 px-4">Selections / Limit</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E5DF]">
                  {filteredEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#FAF9F6]/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#141413]">{ev.name}</div>
                        <div className="text-[11px] font-mono text-[#6B6862]">
                          {ev.clientName} · /g/{ev.slug}
                        </div>
                      </td>
                      <td className="py-3 px-4">{ev.studioName || "—"}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${STATUS_BADGES[ev.status] || STATUS_BADGES.draft}`}
                        >
                          {ev.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{ev.photoCount.toLocaleString()}</td>
                      <td className="py-3 px-4 font-mono">
                        {ev.selectionCount} / {ev.selectionLimit}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#6B6862]">
                        {formatDate(ev.expiresAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openEditEvent(ev)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E8E5DF] bg-white hover:bg-[#141413] hover:text-[#FAF9F6] text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredEvents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#6B6862]">
                        No matching events found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ACTIVITY TAB */}
        {tab === "activity" && (
          <section className="space-y-4">
            <select
              value={logActionFilter}
              onChange={(e) => setLogActionFilter(e.target.value)}
              className="px-4 py-2 text-xs bg-white border border-[#E8E5DF] rounded-full focus:outline-none focus:border-[#141413]"
            >
              <option value="all">All Actions</option>
              {actionOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <div className="bg-white border border-[#E8E5DF] rounded-xl divide-y divide-[#E8E5DF]">
              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6B6862]">
                  No audit logs found.
                </div>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E8E5DF] font-mono text-[10px] text-[#141413]">
                          {log.action}
                        </span>
                        <span className="text-[#6B6862] capitalize text-[11px]">
                          {log.actorType.replace("_", " ")}
                        </span>
                        {log.studioName && (
                          <span className="text-[#141413] font-medium text-[11px]">
                            · {log.studioName}
                          </span>
                        )}
                      </div>
                      {log.metadata && (
                        <div className="text-[10px] font-mono text-[#6B6862] break-all">
                          {JSON.stringify(log.metadata)}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#6B6862] shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* SETTINGS TAB */}
        {tab === "settings" && (
          <section className="max-w-3xl space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingSettings(true);
                setError(null);
                try {
                  const res = await apiFetch<{ settings: PlatformSettingsData }>(
                    "/super-admin/settings",
                    {
                      method: "PATCH",
                      body: JSON.stringify({
                        signupsEnabled: settingsForm.signupsEnabled,
                        maintenanceMode: settingsForm.maintenanceMode,
                        announcementBanner: settingsForm.announcementBanner.trim() || null,
                        announcementEnabled: settingsForm.announcementEnabled,
                        defaultStorageLimitGb: Number(settingsForm.defaultStorageLimitGb),
                        defaultEventLimit: Number(settingsForm.defaultEventLimit),
                        faceSearchGloballyEnabled: settingsForm.faceSearchGloballyEnabled,
                      }),
                    }
                  );
                  setPlatformSettings(res.settings);
                  showToast("Platform settings saved");
                } catch (err) {
                  setError(
                    err instanceof ApiError ? err.message : "Failed to save settings"
                  );
                } finally {
                  setSavingSettings(false);
                }
              }}
              className="space-y-6"
            >
              {/* Global Toggles */}
              <div className="bg-white border border-[#E8E5DF] rounded-xl divide-y divide-[#E8E5DF]">
                {[
                  {
                    key: "signupsEnabled" as const,
                    title: "Allow New Studio Signups",
                    desc: "Turn off to pause new studio registrations during maintenance or invite-only launch.",
                  },
                  {
                    key: "maintenanceMode" as const,
                    title: "Maintenance Mode",
                    desc: "Display a maintenance notice across public pages while keeping Super Admin accessible.",
                  },
                  {
                    key: "faceSearchGloballyEnabled" as const,
                    title: "Global AI Face Search",
                    desc: "Instant kill-switch to enable or pause selfie face search across all galleries.",
                  },
                ].map((item) => {
                  const checked = settingsForm[item.key];
                  return (
                    <div
                      key={item.key}
                      className="px-5 py-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#141413]">
                          {item.title}
                        </div>
                        <div className="text-xs text-[#6B6862] mt-0.5">{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() =>
                          setSettingsForm((prev) => ({
                            ...prev,
                            [item.key]: !prev[item.key],
                          }))
                        }
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                          checked ? "bg-[#141413]" : "bg-[#E8E5DF]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            checked ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Announcement Banner */}
              <div className="bg-white border border-[#E8E5DF] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-medium text-[#141413]">
                      Announcement Banner
                    </h3>
                    <p className="text-xs text-[#6B6862]">
                      Show a short message at the top of the app for all studios.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settingsForm.announcementEnabled}
                    onClick={() =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        announcementEnabled: !prev.announcementEnabled,
                      }))
                    }
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                      settingsForm.announcementEnabled ? "bg-[#141413]" : "bg-[#E8E5DF]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                        settingsForm.announcementEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={300}
                  value={settingsForm.announcementBanner}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      announcementBanner: e.target.value,
                    }))
                  }
                  placeholder="e.g. Scheduled maintenance tonight at 11 PM IST"
                  className="w-full px-3.5 py-2 text-xs bg-[#FAF9F6] border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
                {settingsForm.announcementEnabled && settingsForm.announcementBanner.trim() && (
                  <div className="px-4 py-2 rounded-lg bg-[#141413] text-[#FAF9F6] text-xs text-center">
                    Preview: {settingsForm.announcementBanner}
                  </div>
                )}
              </div>

              {/* Default Limits for New Free Studios */}
              <div className="bg-white border border-[#E8E5DF] rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-[#141413]">
                    Default Limits for New Studios
                  </h3>
                  <p className="text-xs text-[#6B6862]">
                    Applied automatically when a new studio signs up. Existing studios keep their current limits.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                      Default Storage (GB)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={1000}
                      step="0.5"
                      required
                      value={settingsForm.defaultStorageLimitGb}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          defaultStorageLimitGb: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                      Default Event Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      required
                      value={settingsForm.defaultEventLimit}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          defaultEventLimit: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#6B6862] font-mono">
                  {platformSettings?.updatedAt
                    ? `Last saved: ${new Date(platformSettings.updatedAt).toLocaleString()}`
                    : "Not saved yet"}
                </span>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-full bg-[#141413] text-[#FAF9F6] text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {savingSettings ? "Saving..." : "Save Platform Settings"}
                </button>
              </div>
            </form>

            {/* Two-Factor Authentication (2FA) */}
            <div className="bg-white border border-[#E8E5DF] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div>
                    <h3 className="font-serif text-base text-[#141413]">
                      Two-Factor Authentication (2FA)
                    </h3>
                    <p className="text-xs text-[#6B6862]">
                      Required for Super Admin access using Google Authenticator or Authy.
                    </p>
                  </div>
                </div>
                {!totpQrDataUrl && !totpEnabled && (
                  <button
                    type="button"
                    disabled={totpLoading}
                    onClick={() => void handleSetup2fa()}
                    className="px-4 py-2 rounded-full bg-[#141413] text-[#FAF9F6] text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {totpLoading ? "Starting..." : "Enable 2FA"}
                  </button>
                )}
                {totpEnabled && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
                    Enabled
                  </span>
                )}
              </div>

              {totpQrDataUrl && (
                <form
                  onSubmit={handleVerify2fa}
                  className="pt-4 border-t border-[#E8E5DF] flex flex-col sm:flex-row items-start sm:items-center gap-5"
                >
                  <img
                    src={totpQrDataUrl}
                    alt="2FA QR Code"
                    className="w-36 h-36 rounded-lg border border-[#E8E5DF] bg-white p-1.5 shrink-0"
                  />
                  <div className="space-y-3 flex-1 w-full">
                    <p className="text-xs text-[#6B6862]">
                      Scan this QR code in Google Authenticator or Authy, or enter secret:{" "}
                      <span className="font-mono text-[#141413] bg-[#FAF9F6] px-1.5 py-0.5 rounded border border-[#E8E5DF]">
                        {totpSecret}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                        placeholder="6-digit code"
                        className="w-40 px-3.5 py-2 text-xs font-mono tracking-[0.2em] border border-[#E8E5DF] rounded-lg bg-[#FAF9F6] focus:outline-none focus:border-[#141413]"
                      />
                      <button
                        type="submit"
                        disabled={totpLoading || totpCode.length !== 6}
                        className="px-4 py-2 rounded-full bg-[#141413] text-[#FAF9F6] text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        {totpLoading ? "Verifying..." : "Verify & Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTotpQrDataUrl(null);
                          setTotpSecret(null);
                          setTotpCode("");
                        }}
                        className="px-3 py-2 text-xs text-[#6B6862] hover:text-[#141413] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Read-Only Environment Status */}
            {envStatus && (
              <div className="bg-white border border-[#E8E5DF] rounded-xl p-5 space-y-3">
                <h3 className="text-xs uppercase tracking-[0.14em] font-semibold text-[#141413]">
                  System Environment Status (Read-Only)
                </h3>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {[
                    {
                      label: "Owner Allowlist (SUPER_ADMIN_EMAIL)",
                      ok: envStatus.superAdminEmailConfigured,
                      onText: "Configured",
                      offText: "Missing",
                    },
                    {
                      label: "Mandatory Owner 2FA",
                      ok: envStatus.require2fa,
                      onText: "Enforced",
                      offText: "Off",
                    },
                    {
                      label: "Email Service (Resend)",
                      ok: envStatus.resendConfigured,
                      onText: "Connected",
                      offText: "Dev Console Only",
                    },
                    {
                      label: "Billing (Razorpay)",
                      ok: envStatus.razorpayConfigured,
                      onText: "Live",
                      offText: "Manual Pilot Mode",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#FAF9F6] border border-[#E8E5DF]"
                    >
                      <span className="text-[#6B6862]">{item.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          item.ok
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {item.ok ? item.onText : item.offText}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Edit Studio Modal */}
      {editingStudio && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E8E5DF] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E8E5DF] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl text-[#141413]">Customize Studio</h3>
                <p className="text-[11px] font-mono text-[#6B6862]">
                  {editingStudio.slug} · {editingStudio.ownerEmail || "no owner"}
                </p>
              </div>
              <button
                onClick={() => setEditingStudio(null)}
                className="p-1.5 rounded-full hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudio} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                  Studio Name
                </label>
                <input
                  type="text"
                  required
                  value={studioForm.name}
                  onChange={(e) => setStudioForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1.5">
                  Plan Preset (auto-fills limits, still customizable below)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["trial", "starter", "pro"] as const).map((plan) => (
                    <button
                      key={plan}
                      type="button"
                      onClick={() =>
                        setStudioForm((f) => ({
                          ...f,
                          plan,
                          eventLimit: PLAN_PRESETS[plan].eventLimit,
                          storageLimitGb: PLAN_PRESETS[plan].storageLimitGb,
                        }))
                      }
                      className={`py-2 rounded-lg border text-xs font-medium capitalize cursor-pointer transition-colors ${
                        studioForm.plan === plan
                          ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                          : "bg-white text-[#141413] border-[#E8E5DF] hover:bg-[#FAF9F6]"
                      }`}
                    >
                      {PLAN_PRESETS[plan].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Event Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    required
                    value={studioForm.eventLimit}
                    onChange={(e) =>
                      setStudioForm((f) => ({ ...f, eventLimit: Number(e.target.value) }))
                    }
                    className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Storage Limit (GB)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={10000}
                    step="0.1"
                    required
                    value={studioForm.storageLimitGb}
                    onChange={(e) =>
                      setStudioForm((f) => ({
                        ...f,
                        storageLimitGb: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Custom Domain (optional)
                  </label>
                  <input
                    type="text"
                    value={studioForm.customDomain}
                    onChange={(e) =>
                      setStudioForm((f) => ({ ...f, customDomain: e.target.value }))
                    }
                    placeholder="gallery.studio.com"
                    className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Brand Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={studioForm.brandColor}
                      onChange={(e) =>
                        setStudioForm((f) => ({ ...f, brandColor: e.target.value }))
                      }
                      className="h-9 w-10 rounded border border-[#E8E5DF] cursor-pointer"
                    />
                    <input
                      type="text"
                      value={studioForm.brandColor}
                      onChange={(e) =>
                        setStudioForm((f) => ({ ...f, brandColor: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStudio(null)}
                  className="px-4 py-2 rounded-full border border-[#E8E5DF] text-[#6B6862] hover:text-[#141413] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStudio}
                  className="px-5 py-2 rounded-full bg-[#141413] text-[#FAF9F6] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingStudio ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>

            {/* Security & Danger Zone */}
            <div className="px-6 py-4 bg-[#FAF9F6] border-t border-[#E8E5DF] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-[#141413]">Revoke All Sessions</div>
                  <div className="text-[11px] text-[#6B6862]">
                    Forces every user in this studio to sign in again.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeStudioSessions(editingStudio)}
                  className="px-3 py-1.5 rounded-full border border-[#E8E5DF] bg-white hover:bg-[#141413] hover:text-[#FAF9F6] font-medium cursor-pointer shrink-0"
                >
                  Revoke Sessions
                </button>
              </div>

              <div className="pt-3 border-t border-[#E8E5DF]">
                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="inline-flex items-center gap-1.5 text-red-700 hover:underline font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete studio permanently
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-red-700">
                      Type <span className="font-mono font-semibold">{editingStudio.slug}</span>{" "}
                      to confirm deleting all users, events, and photo records.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={deleteConfirmSlug}
                        onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                        placeholder={editingStudio.slug}
                        className="flex-1 px-3 py-1.5 bg-white border border-red-300 rounded-lg font-mono text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={deleteConfirmSlug.trim() !== editingStudio.slug}
                        onClick={() => handleDeleteStudio(editingStudio)}
                        className="px-3.5 py-1.5 rounded-full bg-red-600 text-white font-medium disabled:opacity-40 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E8E5DF] rounded-2xl w-full max-w-md shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E8E5DF] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl text-[#141413]">Edit Event</h3>
                <p className="text-[11px] font-mono text-[#6B6862]">
                  {editingEvent.studioName || "Studio"} · /g/{editingEvent.slug}
                </p>
              </div>
              <button
                onClick={() => setEditingEvent(null)}
                className="p-1.5 rounded-full hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={eventForm.name}
                  onChange={(e) => setEventForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Status
                  </label>
                  <select
                    value={eventForm.status}
                    onChange={(e) =>
                      setEventForm((f) => ({
                        ...f,
                        status: e.target.value as EventRow["status"],
                      }))
                    }
                    className="w-full px-3 py-2 border border-[#E8E5DF] rounded-lg bg-white focus:outline-none focus:border-[#141413]"
                  >
                    <option value="draft">Draft</option>
                    <option value="ready">Ready</option>
                    <option value="submitted">Submitted</option>
                    <option value="locked">Locked</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                    Selection Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    required
                    value={eventForm.selectionLimit}
                    onChange={(e) =>
                      setEventForm((f) => ({
                        ...f,
                        selectionLimit: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B6862] mb-1">
                  Expiry Date (leave blank for no expiry)
                </label>
                <input
                  type="date"
                  value={eventForm.expiresAt}
                  onChange={(e) =>
                    setEventForm((f) => ({ ...f, expiresAt: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 border border-[#E8E5DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 rounded-full border border-[#E8E5DF] text-[#6B6862] hover:text-[#141413] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="px-5 py-2 rounded-full bg-[#141413] text-[#FAF9F6] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingEvent ? "Saving..." : "Save Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

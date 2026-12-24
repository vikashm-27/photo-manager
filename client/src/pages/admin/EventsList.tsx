import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  LogOut,
  Folder,
  Lock,
  Unlock,
  X,
  Calendar,
  Share2,
  Heart,
  Copy,
  Check,
  Camera,
  Search,
  Upload,
  Images,
  CheckCircle2,
  QrCode,
  Trash2,
  LayoutGrid,
  PanelLeft,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Sun,
  Shield,
  Settings as SettingsIcon,
} from "lucide-react";
import { useTheme } from "../../lib/theme";
import QrCardModal from "../../components/admin/QrCardModal";
import {
  apiFetch,
  ApiError,
  buildMediaUrl,
  clearAdminTokens,
  getAdminRefreshToken,
  type AdminUser,
  type EventItem,
} from "../../lib/api";

const STATUS_STYLES: Record<EventItem["status"], string> = {
  draft: "bg-bone text-stone border-hairline",
  ready: "bg-sage/10 text-sage border-sage/25",
  submitted: "bg-bronze/10 text-bronze border-bronze/25",
  locked: "bg-red-50 text-red-700 border-red-200",
};

export default function EventsList() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | EventItem["status"]>("all");
  const [viewMode, setViewMode] = useState<"spotlight" | "cards">("spotlight");
  const [spotlightId, setSpotlightId] = useState<string | null>(null);

  // Create event form state
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [selectionLimit, setSelectionLimit] = useState(450);
  const [password, setPassword] = useState("");
  const [foldersInput, setFoldersInput] = useState("Haldi, Sangeet, Wedding, Reception");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedPasswordId, setCopiedPasswordId] = useState<string | null>(null);
  const [revealedPasswordId, setRevealedPasswordId] = useState<string | null>(null);
  const [editingPasswordId, setEditingPasswordId] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [savingPasscode, setSavingPasscode] = useState(false);
  const [qrEvent, setQrEvent] = useState<EventItem | null>(null);
  const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const me = await apiFetch<{ user: AdminUser }>("/auth/me");
        setUser(me.user);
        const data = await apiFetch<{ events: EventItem[] }>("/admin/events");
        setEvents(data.events);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          navigate("/login", { replace: true });
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [navigate]);

  async function handleLogout() {
    const refreshToken = getAdminRefreshToken();
    await apiFetch("/auth/logout", {
      method: "POST",
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    }).catch(() => undefined);
    clearAdminTokens();
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("event_selections_")) localStorage.removeItem(key);
      }
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith("gallery_token_")) sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
    navigate("/login", { replace: true });
  }

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const folderList = foldersInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiFetch<{ event: EventItem }>("/admin/events", {
        method: "POST",
        body: JSON.stringify({
          name,
          clientName,
          eventDate: eventDate || null,
          selectionLimit: Number(selectionLimit),
          password,
          folders: folderList,
        }),
      });

      setEvents((prev) => [res.event, ...prev]);
      setShowCreate(false);
      setName("");
      setClientName("");
      setEventDate("");
      setPassword("");
      setSelectionLimit(450);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Failed to create event");
    } finally {
      setCreating(false);
    }
  }

  async function toggleLock(ev: EventItem) {
    const nextStatus = ev.status === "locked" ? "ready" : "locked";
    const res = await apiFetch<{ event: EventItem }>(`/admin/events/${ev.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    setEvents((prev) =>
      prev.map((item) => (item.id === ev.id ? { ...item, status: res.event.status } : item))
    );
  }

  async function handleSavePasscode(ev: EventItem) {
    const trimmed = passcodeInput.trim();
    if (trimmed.length < 4) return;
    setSavingPasscode(true);
    try {
      await apiFetch(`/admin/events/${ev.id}`, {
        method: "PATCH",
        body: JSON.stringify({ password: trimmed }),
      });
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, galleryPasscode: trimmed } : item
        )
      );
      setEditingPasswordId(null);
      setPasscodeInput("");
      setRevealedPasswordId(ev.id);
    } finally {
      setSavingPasscode(false);
    }
  }

  async function handleDeleteEvent(ev: EventItem) {
    setDeletingId(ev.id);
    try {
      await apiFetch(`/admin/events/${ev.id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((item) => item.id !== ev.id));
      setEventToDelete(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete event");
    } finally {
      setDeletingId(null);
    }
  }

  const totalPhotos = useMemo(
    () => events.reduce((acc, ev) => acc + ev.photoCount, 0),
    [events]
  );
  const submittedCount = useMemo(
    () => events.filter((ev) => ev.status === "submitted").length,
    [events]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesStatus = statusFilter === "all" || ev.status === statusFilter;
      const matchesQuery =
        !q ||
        ev.name.toLowerCase().includes(q) ||
        ev.clientName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [events, searchQuery, statusFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-alabaster flex items-center justify-center text-sm text-stone">
        Loading studio workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink">
      {/* Top Studio Header */}
      <header className="bg-alabaster/90 backdrop-blur-md border-b border-hairline sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2.5 shrink-0"
              title="Mementa Home"
            >
              <img
                src="/mementa-logo.png"
                alt="Mementa"
                className="h-6 sm:h-7 w-auto mix-blend-multiply dark:invert"
              />
              <span className="hidden sm:inline text-[10px] uppercase tracking-[0.2em] text-stone border-l border-hairline pl-2.5">
                Workspace
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {user && (
              <Link
                to="/admin/settings"
                title="Studio Settings"
                className="text-xs text-stone hover:text-ink hidden md:inline px-3 py-1.5 rounded-sm bg-bone border border-hairline transition-colors"
              >
                {user.name}
              </Link>
            )}
            {user?.role === "super_admin" && (
              <Link
                to="/super-admin"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-sm bg-bone border border-hairline text-ink hover:bg-ink hover:text-alabaster transition-colors"
                title="Super Admin Console"
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Super Admin</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-sm hover:bg-ink/90 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Event</span>
              <span className="sm:hidden">New</span>
            </button>
            <Link
              to="/admin/settings"
              title="Studio Settings"
              aria-label="Studio Settings"
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors"
            >
              <SettingsIcon className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Atelier Light" : "Switch to Dark Mode"}
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone border border-transparent hover:border-hairline transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-stone">
              Event Index
            </p>
            <h1 className="font-serif text-3xl text-ink tracking-tight">
              Studio Galleries
            </h1>
          </div>
        </div>

        {/* Compact Studio Overview Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-bone/50 border border-hairline rounded-sm px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-stone font-medium">
                Active Galleries
              </p>
              <p className="font-serif text-2xl text-ink tabular-nums mt-0.5">{events.length}</p>
            </div>
            <div className="w-9 h-9 rounded-sm bg-alabaster border border-hairline text-bronze flex items-center justify-center">
              <Folder className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-bone/50 border border-hairline rounded-sm px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-stone font-medium">
                Total Photos Hosted
              </p>
              <p className="font-serif text-2xl text-ink tabular-nums mt-0.5">
                {totalPhotos.toLocaleString()}
              </p>
            </div>
            <div className="w-9 h-9 rounded-sm bg-alabaster border border-hairline text-sage flex items-center justify-center">
              <Images className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-bone/50 border border-hairline rounded-sm px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-stone font-medium">
                Client Submissions
              </p>
              <p className="font-serif text-2xl text-ink tabular-nums mt-0.5">
                {submittedCount}
              </p>
            </div>
            <div className="w-9 h-9 rounded-sm bg-alabaster border border-hairline text-bronze flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Search, Status Filter & View Mode Toggle */}
        {events.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-stone absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event or client name..."
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-alabaster border border-hairline rounded-sm text-ink placeholder:text-stone/60 focus:outline-none focus:border-ink transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "ready", "submitted", "draft", "locked"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-sm border capitalize transition-colors cursor-pointer ${
                      statusFilter === status
                        ? "bg-ink text-alabaster border-ink"
                        : "bg-alabaster text-stone border-hairline hover:text-ink hover:border-ink/40"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center border border-hairline rounded-sm bg-bone/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("spotlight")}
                  title="Spotlight & Ledger view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                    viewMode === "spotlight"
                      ? "bg-ink text-alabaster"
                      : "text-stone hover:text-ink"
                  }`}
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Spotlight</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  title="3-Column Cards view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                    viewMode === "cards"
                      ? "bg-ink text-alabaster"
                      : "text-stone hover:text-ink"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cards</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Events Workspace (Option C Spotlight+Ledger OR Option A 3-Column Cards) */}
        {events.length === 0 ? (
          <div className="bg-bone/40 border border-hairline rounded-sm py-24 px-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-sm bg-alabaster border border-hairline flex items-center justify-center mx-auto text-bronze">
              <Camera className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="font-serif text-2xl text-ink">No event galleries yet</p>
              <p className="text-xs text-stone max-w-sm mx-auto">
                Create your first client gallery to start uploading JPEG, PNG, or WebP ceremony
                photos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-sm hover:bg-ink/90 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Event</span>
            </button>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="bg-bone/40 border border-hairline rounded-sm py-16 text-center text-xs text-stone">
            No galleries match your search or status filter.
          </div>
        ) : viewMode === "spotlight" ? (
          (() => {
            const activeEv =
              filteredEvents.find((e) => e.id === spotlightId) ?? filteredEvents[0];
            const pct =
              activeEv.selectionLimit > 0
                ? Math.min(
                    100,
                    Math.round((activeEv.selectionCount / activeEv.selectionLimit) * 100)
                  )
                : 0;
            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Active Spotlight Card */}
                <div className="lg:col-span-7 bg-alabaster border border-hairline rounded-sm overflow-hidden">
                  <div className="relative h-48 sm:h-56 p-6 flex flex-col justify-between overflow-hidden bg-bone">
                    <img
                      src={
                        activeEv.coverPhotoKey
                          ? buildMediaUrl(activeEv.coverPhotoKey) || "/studio-portrait.jpg"
                          : "/studio-portrait.jpg"
                      }
                      alt={activeEv.name}
                      className="absolute inset-0 w-full h-full object-cover object-[center_25%]"
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith("/studio-portrait.jpg")) {
                          e.currentTarget.src = "/studio-portrait.jpg";
                        }
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/20 to-ink/40" />

                    <div className="relative z-10 flex items-center justify-between gap-3">
                      <span className="text-[10px] uppercase tracking-[0.22em] px-2.5 py-1 rounded-sm bg-ink/60 backdrop-blur-xs text-alabaster">
                        Active Spotlight
                      </span>
                      <span
                        className="text-[11px] font-medium px-2.5 py-0.5 rounded-sm capitalize bg-paper/95 text-darkroom border border-hairline shadow-xs"
                      >
                        {activeEv.status}
                      </span>
                    </div>
                    <div className="relative z-10 flex items-end justify-between gap-4 text-alabaster">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-xs bg-ink/55 backdrop-blur-xs px-2.5 py-1 rounded-sm">
                          /g/{activeEv.slug}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const url = `${window.location.origin}/g/${activeEv.slug}`;
                            await navigator.clipboard.writeText(url);
                            setCopiedId(activeEv.id);
                            window.setTimeout(() => setCopiedId(null), 2000);
                          }}
                          title="Copy gallery link"
                          className="p-1.5 rounded-sm bg-ink/55 backdrop-blur-xs text-alabaster hover:bg-ink/80 transition-colors cursor-pointer"
                        >
                          {copiedId === activeEv.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-300" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <span className="font-mono text-xs bg-ink/55 backdrop-blur-xs px-2.5 py-1 rounded-sm tabular-nums">
                        {activeEv.photoCount.toLocaleString()} photos
                      </span>
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h2 className="font-serif text-3xl font-semibold text-ink tracking-tight leading-tight">
                          {activeEv.name}
                        </h2>
                        <div className="text-xs text-stone flex items-center gap-2.5 mt-1">
                          <span>{activeEv.clientName}</span>
                          {activeEv.eventDate && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                              <Calendar className="w-3 h-3" />
                              {activeEv.eventDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeEv.folders.map((f) => (
                        <span
                          key={f.id}
                          className="inline-flex items-center gap-1 text-[11px] text-ink/80 bg-bone/70 border border-hairline px-2.5 py-0.5 rounded-sm"
                        >
                          <Folder className="w-3 h-3 text-stone" />
                          {f.name}
                        </span>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-stone">Client Selection</span>
                        <span className="text-ink font-medium">
                          {activeEv.selectionCount} / {activeEv.selectionLimit} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-hairline rounded-sm overflow-hidden">
                        <div
                          className={`h-full rounded-sm transition-all duration-300 ${
                            pct >= 100 ? "bg-sage" : "bg-bronze"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Gallery Password Bar */}
                    <div className="px-3.5 py-2.5 bg-bone/60 border border-hairline rounded-sm space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <KeyRound className="w-3.5 h-3.5 text-bronze shrink-0" />
                          <span className="text-stone">Gallery PIN:</span>
                          <span className="font-mono text-ink truncate">
                            {activeEv.galleryPasscode
                              ? revealedPasswordId === activeEv.id
                                ? activeEv.galleryPasscode
                                : "••••••••"
                              : "Not saved yet"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {activeEv.galleryPasscode ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPasswordId((prev) =>
                                    prev === activeEv.id ? null : activeEv.id
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-hairline bg-alabaster text-[11px] font-medium text-ink hover:border-ink/40 transition-colors cursor-pointer"
                              >
                                {revealedPasswordId === activeEv.id ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>Hide</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Show Password</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(activeEv.galleryPasscode!);
                                  setCopiedPasswordId(activeEv.id);
                                  window.setTimeout(() => setCopiedPasswordId(null), 2000);
                                }}
                                title="Copy password"
                                className="p-1.5 rounded-sm border border-hairline bg-alabaster text-stone hover:text-ink transition-colors cursor-pointer"
                              >
                                {copiedPasswordId === activeEv.id ? (
                                  <Check className="w-3.5 h-3.5 text-sage" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPasswordId(activeEv.id);
                                  setPasscodeInput(activeEv.galleryPasscode || "");
                                }}
                                className="text-[11px] text-stone hover:text-ink underline underline-offset-2 cursor-pointer px-1"
                              >
                                Edit
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPasswordId(activeEv.id);
                                setPasscodeInput("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-bronze/40 bg-alabaster text-[11px] font-medium text-bronze hover:bg-bronze hover:text-alabaster transition-colors cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Set Password</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {editingPasswordId === activeEv.id && (
                        <div className="flex items-center gap-2 pt-1.5 border-t border-hairline">
                          <input
                            type="text"
                            minLength={6}
                            value={passcodeInput}
                            onChange={(e) => setPasscodeInput(e.target.value)}
                            placeholder="New PIN (min 6 chars)"
                            className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-alabaster border border-hairline rounded-sm text-ink focus:outline-none focus:border-ink"
                          />
                          <button
                            type="button"
                            disabled={savingPasscode || passcodeInput.trim().length < 6}
                            onClick={() => void handleSavePasscode(activeEv)}
                            className="px-3 py-1.5 bg-ink text-alabaster text-[11px] font-medium rounded-sm hover:bg-ink/90 disabled:opacity-40 cursor-pointer"
                          >
                            {savingPasscode ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPasswordId(null)}
                            className="px-2 py-1.5 text-[11px] text-stone hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/events/${activeEv.id}`)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-ink text-alabaster text-xs font-medium rounded-sm hover:bg-ink/90 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Open Uploader</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/events/${activeEv.id}/selections`)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-hairline bg-bone/60 text-ink text-xs font-medium rounded-sm hover:border-ink/40 transition-colors cursor-pointer"
                        >
                          <Heart className="w-3.5 h-3.5 text-bronze" />
                          <span>Selections</span>
                        </button>
                      </div>

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const galleryUrl = `${window.location.origin}/g/${activeEv.slug}`;
                            await navigator.clipboard.writeText(galleryUrl);
                            setCopiedId(activeEv.id);
                            window.setTimeout(() => setCopiedId(null), 2000);
                          }}
                          title="Copy gallery link"
                          className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
                        >
                          {copiedId === activeEv.id ? (
                            <Check className="w-4 h-4 text-sage" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const galleryUrl = `${window.location.origin}/g/${activeEv.slug}`;
                            const msg = `Hi ${activeEv.clientName}, your event gallery "${activeEv.name}" is ready! Open it here: ${galleryUrl} (Please use the gallery password shared with you to select up to ${activeEv.selectionLimit} photos.)`;
                            window.open(
                              `https://wa.me/?text=${encodeURIComponent(msg)}`,
                              "_blank"
                            );
                          }}
                          title="Share via WhatsApp"
                          className="p-2 rounded-sm text-stone hover:text-sage hover:bg-bone transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrEvent(activeEv)}
                          title="Table QR Standee"
                          className="p-2 rounded-sm text-stone hover:text-bronze hover:bg-bone transition-colors cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLock(activeEv)}
                          title={activeEv.status === "locked" ? "Unlock gallery" : "Lock gallery"}
                          className="p-2 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
                        >
                          {activeEv.status === "locked" ? (
                            <Unlock className="w-4 h-4" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventToDelete(activeEv)}
                          title="Delete event"
                          className="p-2 rounded-sm text-stone hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Studio Ledger */}
                <div className="lg:col-span-5 bg-alabaster border border-hairline rounded-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-hairline bg-bone/60 flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-stone">
                    <span>Studio Ledger</span>
                    <span className="font-mono tabular-nums">{filteredEvents.length} Events</span>
                  </div>
                  <div className="divide-y divide-hairline max-h-[520px] overflow-y-auto">
                    {filteredEvents.map((ev) => {
                      const isSelected = ev.id === activeEv.id;
                      const dotColor =
                        ev.status === "ready"
                          ? "bg-sage"
                          : ev.status === "submitted"
                            ? "bg-bronze"
                            : ev.status === "locked"
                              ? "bg-red-600"
                              : "bg-stone";
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSpotlightId(ev.id)}
                          className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected ? "bg-bone/80" : "hover:bg-bone/40"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                              <span className="font-serif text-lg font-medium text-ink truncate">
                                {ev.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone pl-4 flex items-center gap-2 mt-0.5">
                              <span className="truncate">{ev.clientName}</span>
                              <span>&middot;</span>
                              <span className="font-mono tabular-nums shrink-0">
                                {ev.photoCount.toLocaleString()} photos
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-xs text-ink tabular-nums">
                              {ev.selectionCount}/{ev.selectionLimit}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-stone capitalize">
                              {ev.status}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          /* Option A: 3-Column Premium Gallery Cards */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEvents.map((ev) => {
              const pct =
                ev.selectionLimit > 0
                  ? Math.min(100, Math.round((ev.selectionCount / ev.selectionLimit) * 100))
                  : 0;
              return (
                <div
                  key={ev.id}
                  className="bg-alabaster border border-hairline rounded-sm overflow-hidden flex flex-col hover:border-ink/35 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/events/${ev.id}`)}
                    className="relative h-36 p-4 flex flex-col justify-between text-left overflow-hidden bg-bone cursor-pointer group"
                  >
                    <img
                      src={
                        ev.coverPhotoKey
                          ? buildMediaUrl(ev.coverPhotoKey) || "/studio-portrait.jpg"
                          : "/studio-portrait.jpg"
                      }
                      alt={ev.name}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith("/studio-portrait.jpg")) {
                          e.currentTarget.src = "/studio-portrait.jpg";
                        }
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/20 to-ink/35" />

                    <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-sm bg-ink/55 text-alabaster tabular-nums">
                        {ev.photoCount.toLocaleString()} photos
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-sm border capitalize bg-alabaster/95 ${STATUS_STYLES[ev.status]}`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <span className="relative z-10 font-mono text-[10px] text-alabaster/90 truncate">
                      /g/{ev.slug}
                    </span>
                  </button>

                  <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/events/${ev.id}`)}
                        className="text-left group cursor-pointer w-full"
                      >
                        <h3 className="font-serif text-2xl font-semibold text-ink group-hover:text-bronze transition-colors truncate">
                          {ev.name}
                        </h3>
                        <div className="text-xs text-stone flex items-center justify-between gap-2 mt-0.5">
                          <span className="truncate">{ev.clientName}</span>
                          {ev.eventDate && (
                            <span className="font-mono text-[11px] shrink-0">
                              {ev.eventDate}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex flex-wrap gap-1.5">
                        {ev.folders.slice(0, 4).map((f) => (
                          <span
                            key={f.id}
                            className="text-[10px] text-ink/80 bg-bone/70 border border-hairline px-2 py-0.5 rounded-sm"
                          >
                            {f.name}
                          </span>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-stone">Selected</span>
                          <span className="text-ink">
                            {ev.selectionCount} / {ev.selectionLimit}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-bone rounded-sm overflow-hidden">
                          <div
                            className={`h-full rounded-sm ${
                              pct >= 100 ? "bg-sage" : "bg-bronze"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="px-2.5 py-1.5 bg-bone/60 border border-hairline rounded-sm flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <KeyRound className="w-3 h-3 text-bronze shrink-0" />
                          <span className="font-mono text-ink truncate">
                            {ev.galleryPasscode
                              ? revealedPasswordId === ev.id
                                ? ev.galleryPasscode
                                : "••••••••"
                              : "Not saved"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {ev.galleryPasscode ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPasswordId((prev) =>
                                    prev === ev.id ? null : ev.id
                                  )
                                }
                                className="px-2 py-0.5 rounded-sm border border-hairline bg-alabaster text-[10px] font-medium text-ink hover:border-ink/40 cursor-pointer"
                              >
                                {revealedPasswordId === ev.id ? "Hide" : "Show"}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(ev.galleryPasscode!);
                                  setCopiedPasswordId(ev.id);
                                  window.setTimeout(() => setCopiedPasswordId(null), 2000);
                                }}
                                title="Copy password"
                                className="p-1 rounded-sm text-stone hover:text-ink transition-colors cursor-pointer"
                              >
                                {copiedPasswordId === ev.id ? (
                                  <Check className="w-3 h-3 text-sage" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setViewMode("spotlight");
                                setSpotlightId(ev.id);
                                setEditingPasswordId(ev.id);
                                setPasscodeInput("");
                              }}
                              className="px-2 py-0.5 rounded-sm border border-bronze/40 bg-alabaster text-[10px] font-medium text-bronze hover:bg-bronze hover:text-alabaster cursor-pointer"
                            >
                              Set Password
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/events/${ev.id}`)}
                        className="text-xs font-medium text-ink hover:text-bronze transition-colors cursor-pointer"
                      >
                        Manage &amp; Upload &rarr;
                      </button>
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/events/${ev.id}/selections`)}
                          title="View selections & export"
                          className="p-1.5 rounded-sm text-stone hover:text-bronze hover:bg-bone transition-colors cursor-pointer"
                        >
                          <Heart className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const galleryUrl = `${window.location.origin}/g/${ev.slug}`;
                            await navigator.clipboard.writeText(galleryUrl);
                            setCopiedId(ev.id);
                            window.setTimeout(() => setCopiedId(null), 2000);
                          }}
                          title="Copy gallery link"
                          className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
                        >
                          {copiedId === ev.id ? (
                            <Check className="w-3.5 h-3.5 text-sage" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrEvent(ev)}
                          title="Table QR Standee"
                          className="p-1.5 rounded-sm text-stone hover:text-bronze hover:bg-bone transition-colors cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLock(ev)}
                          title={ev.status === "locked" ? "Unlock gallery" : "Lock gallery"}
                          className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
                        >
                          {ev.status === "locked" ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventToDelete(ev)}
                          title="Delete event"
                          className="p-1.5 rounded-sm text-stone hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Create New Event Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-alabaster border border-hairline rounded-sm w-full max-w-md p-6 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-serif text-xl text-ink">Create New Event</h2>
                <p className="text-xs text-stone mt-0.5">
                  Set up ceremony folders and client access password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-sm text-stone hover:text-ink hover:bg-bone transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-sm px-3.5 py-2.5">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ananya & Rohan Wedding"
                  className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                    Client Name
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ananya & Rohan"
                    className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                    Event Date
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                    Selection Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={selectionLimit}
                    onChange={(e) => setSelectionLimit(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                    Gallery Password
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-stone font-medium mb-1.5">
                  Ceremony Folders (comma-separated)
                </label>
                <input
                  type="text"
                  value={foldersInput}
                  onChange={(e) => setFoldersInput(e.target.value)}
                  placeholder="Haldi, Sangeet, Wedding, Reception"
                  className="w-full px-3.5 py-2.5 text-sm border border-hairline rounded-sm bg-alabaster text-ink placeholder:text-stone/50 focus:outline-none focus:border-ink transition-colors"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs font-medium text-stone hover:text-ink transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 bg-ink text-alabaster text-xs font-medium tracking-wide rounded-sm hover:bg-ink/90 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {creating ? "Creating..." : "Create Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {qrEvent && (
        <QrCardModal
          eventName={qrEvent.name}
          clientName={qrEvent.clientName}
          slug={qrEvent.slug}
          onClose={() => setQrEvent(null)}
        />
      )}

      {/* Delete Event Confirmation Modal */}
      {eventToDelete && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-alabaster border border-hairline rounded-sm w-full max-w-sm p-6 text-ink shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <div className="w-9 h-9 rounded-sm bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-serif text-base text-ink">Delete Event Gallery?</h3>
                <p className="text-xs text-stone">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-stone leading-relaxed">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-ink">&ldquo;{eventToDelete.name}&rdquo;</span>?
              All photos, ceremony folders, and client selections will be permanently deleted.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEventToDelete(null)}
                disabled={deletingId === eventToDelete.id}
                className="px-4 py-2 text-xs font-medium text-stone hover:text-ink transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteEvent(eventToDelete)}
                disabled={deletingId === eventToDelete.id}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-medium rounded-sm transition-colors cursor-pointer"
              >
                {deletingId === eventToDelete.id ? "Deleting..." : "Delete Event"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, LogOut, Folder, Lock, Unlock, X, Calendar, Share2, Heart, Copy, Check } from "lucide-react";
import {
  apiFetch,
  ApiError,
  type AdminUser,
  type EventItem,
} from "../../lib/api";

const STATUS_STYLES: Record<EventItem["status"], string> = {
  draft: "bg-stone-100 text-stone-600 border-stone-200",
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  submitted: "bg-amber-50 text-amber-800 border-amber-200",
  locked: "bg-stone-200 text-stone-700 border-stone-300",
};

export default function EventsList() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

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
    await apiFetch("/auth/logout", { method: "POST" });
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-400">
        Loading studio workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <header className="bg-white/90 backdrop-blur-md border-b border-stone-200/80 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div>
            <h1 className="font-serif text-2xl text-zinc-900 tracking-tight">
              Studio Galleries
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {user && (
              <span className="text-xs text-zinc-500 hidden sm:inline">
                {user.name}
              </span>
            )}
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Event
            </button>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-2 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">
        {events.length === 0 ? (
          <div className="bg-white border border-stone-200/90 rounded-xl py-24 text-center shadow-2xs">
            <p className="font-serif text-xl text-zinc-800">No events yet</p>
            <p className="text-sm text-zinc-400 mt-1.5 mb-6">
              Create your first client gallery to begin uploading photos.
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium tracking-wide rounded-full hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Event
            </button>
          </div>
        ) : (
          <div className="bg-white border border-stone-200/90 rounded-xl overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-[11px] uppercase tracking-[0.14em] text-zinc-500 bg-[#FAF9F6]/80">
                  <th className="py-3.5 px-5 font-medium">Event &amp; Client</th>
                  <th className="py-3.5 px-4 font-medium hidden md:table-cell">Ceremonies</th>
                  <th className="py-3.5 px-4 font-medium">Photos</th>
                  <th className="py-3.5 px-4 font-medium">Selection</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#FAF9F6]/70 transition-colors">
                    <td className="py-4 px-5">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/events/${ev.id}`)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-medium text-zinc-900 group-hover:underline">
                          {ev.name}
                        </div>
                        <div className="text-xs text-zinc-500 flex items-center gap-2 mt-0.5">
                          <span>{ev.clientName}</span>
                          {ev.eventDate && (
                            <span className="inline-flex items-center gap-1 text-zinc-400">
                              <Calendar className="w-3 h-3" />
                              {ev.eventDate}
                            </span>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-4 px-4 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1.5">
                        {ev.folders.map((f) => (
                          <span
                            key={f.id}
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-600 bg-stone-100 px-2.5 py-0.5 rounded-full"
                          >
                            <Folder className="w-3 h-3 text-zinc-400" />
                            {f.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-zinc-700 tabular-nums">
                      {ev.photoCount}
                    </td>
                    <td className="py-4 px-4 text-zinc-700 tabular-nums">
                      {ev.selectionCount} / {ev.selectionLimit}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border capitalize ${STATUS_STYLES[ev.status]}`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/events/${ev.id}/selections`)}
                          title="View selections & export"
                          className="p-2 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors cursor-pointer"
                        >
                          <Heart className="w-4 h-4" />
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
                          className="p-2 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors cursor-pointer"
                        >
                          {copiedId === ev.id ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const galleryUrl = `${window.location.origin}/g/${ev.slug}`;
                            const msg = `Hi ${ev.clientName}, your event gallery "${ev.name}" is ready! Open it here: ${galleryUrl} (Please use the gallery password shared with you to select up to ${ev.selectionLimit} photos.)`;
                            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
                          }}
                          title="Share via WhatsApp"
                          className="p-2 rounded-full text-zinc-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleLock(ev)}
                          title={ev.status === "locked" ? "Unlock gallery" : "Lock gallery"}
                          className="p-2 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-stone-100 transition-colors cursor-pointer"
                        >
                          {ev.status === "locked" ? (
                            <Unlock className="w-4 h-4" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-serif text-lg text-stone-900">Create New Event</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rahul & Priya Wedding"
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                    Client Name
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Rahul & Priya"
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                    Event Date
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                    Selection Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={selectionLimit}
                    onChange={(e) => setSelectionLimit(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                    Gallery Password
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 4 chars"
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-1">
                  Ceremony Folders (comma-separated)
                </label>
                <input
                  type="text"
                  value={foldersInput}
                  onChange={(e) => setFoldersInput(e.target.value)}
                  placeholder="Haldi, Sangeet, Wedding, Reception"
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded focus:outline-none focus:border-stone-800"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 bg-stone-900 text-white text-xs tracking-wide rounded hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                >
                  {creating ? "Creating..." : "Create Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

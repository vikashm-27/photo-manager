import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, ArrowLeft, Building2, HardDrive, Shield } from "lucide-react";
import { apiFetch, ApiError } from "../../lib/api";

interface StudioRow {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
  plan: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  eventLimit: number;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  studioId: string | null;
  eventId: string | null;
  actorType: string;
  action: string;
  createdAt: string;
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const [studios, setStudios] = useState<StudioRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ totalStudios: number; studios: StudioRow[]; auditLogs: AuditLogRow[] }>(
      "/super-admin/overview"
    )
      .then((res) => {
        setStudios(res.studios);
        setLogs(res.auditLogs);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          navigate("/login", { replace: true });
        } else {
          setError(err instanceof ApiError ? err.message : "Failed to load super admin data");
        }
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-sm text-zinc-400">
        Loading Super Admin Console...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="bg-zinc-950/85 backdrop-blur-xl border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/admin"
              className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/5"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-400" />
              <h1 className="font-bold text-lg text-white">Super Admin Console</h1>
            </div>
          </div>
          <span className="text-xs font-mono text-zinc-400">{studios.length} Studios</span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {error && (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <span>Studios &amp; Storage</span>
          </h2>
          <div className="bg-zinc-900/70 border border-white/10 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 bg-zinc-950/70 uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Studio</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Storage Used</th>
                  <th className="py-3 px-4">Event Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {studios.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{s.name}</div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        {s.slug}.yourapp.in
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-indigo-300 font-medium">{s.plan}</td>
                    <td className="py-3 px-4 font-mono text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <HardDrive className="w-3 h-3 text-zinc-500" />
                        {(s.storageUsedBytes / (1024 * 1024)).toFixed(1)} MB /{" "}
                        {(s.storageLimitBytes / (1024 * 1024 * 1024)).toFixed(1)} GB
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-300">{s.eventLimit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>Recent Audit Logs</span>
          </h2>
          <div className="bg-zinc-900/70 border border-white/10 rounded-2xl divide-y divide-white/[0.06]">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">No audit logs yet.</div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="px-4 py-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-indigo-300">
                      {log.action}
                    </span>
                    <span className="text-zinc-400 capitalize">{log.actorType}</span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

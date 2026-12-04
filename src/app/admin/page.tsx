import type { Metadata } from "next";
import { SetupNotice } from "@/components/setup-notice";
import {
  resolveContentReport,
  setReportVisibility,
  setUserRole,
  setUserSuspension,
  updateStation,
} from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { CONGESTION_META } from "@/lib/constants";
import { formatDateTime, stripHtml, timeAgo } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { USER_ROLES, type CongestionLevel, type UserRole } from "@/lib/types";

export const metadata: Metadata = { title: "Panel administrativo" };
export const dynamic = "force-dynamic";

type ProfileRow = {
  id: string;
  username: string;
  display_name: string | null;
  role: UserRole;
  is_suspended: boolean;
  reputation: number;
  reports_count: number;
  created_at: string;
};

type ReportRow = {
  id: string;
  created_at: string;
  congestion_level: Exclude<CongestionLevel, "gray">;
  reliability_score: number;
  is_hidden: boolean;
  comment: string | null;
  incident_type: string | null;
  station_id: string;
};

type StationRow = {
  id: string;
  name: string;
  slug: string;
  district: string;
  address: string;
  is_active: boolean;
};

type ContentReportRow = {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  message_id: string | null;
};

export default async function AdminPage() {
  const admin = await requireAdmin();
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-bold">Panel administrativo</h1>
        <div className="mt-6"><SetupNotice /></div>
      </div>
    );
  }

  // eslint-disable-next-line react-hooks/purity
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    usersCount,
    reportsTodayCount,
    stationsCount,
    pendingCount,
    profilesResult,
    reportsResult,
    stationsResult,
    contentResult,
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("reports").select("id", { count: "exact", head: true }).gte("created_at", startOfToday.toISOString()),
    supabase.from("stations").select("id", { count: "exact", head: true }),
    supabase.from("content_reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("profiles").select("id, username, display_name, role, is_suspended, reputation, reports_count, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("reports").select("id, created_at, congestion_level, reliability_score, is_hidden, comment, incident_type, station_id").gte("created_at", since24h).order("created_at", { ascending: false }).limit(100),
    supabase.from("stations").select("id, name, slug, district, address, is_active").order("order_index", { ascending: true }),
    supabase.from("content_reports").select("id, reason, status, created_at, message_id").eq("status", "pending").order("created_at", { ascending: false }).limit(50),
  ]);

  const profiles = (profilesResult.data ?? []) as unknown as ProfileRow[];
  const reports = (reportsResult.data ?? []) as unknown as ReportRow[];
  const stations = (stationsResult.data ?? []) as unknown as StationRow[];
  const contentReports = (contentResult.data ?? []) as unknown as ContentReportRow[];

  const trend = (["green", "yellow", "orange", "red"] as const).map((level) => ({
    level,
    count: reports.filter((report) => report.congestion_level === level).length,
  }));
  const avgReliability = reports.length
    ? Math.round(reports.reduce((sum, report) => sum + report.reliability_score, 0) / reports.length)
    : 0;
  const stationNames = new Map(stations.map((station) => [station.id, station.name]));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Panel administrativo</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Sesión de {admin.email} · rol <strong className="capitalize">{admin.role}</strong>. La autorización se verifica en el servidor y con RLS.
          </p>
        </div>
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Usuarios" value={usersCount.count ?? 0} />
        <StatCard label="Reportes hoy" value={reportsTodayCount.count ?? 0} />
        <StatCard label="Estaciones" value={stationsCount.count ?? stations.length} />
        <StatCard label="Denuncias pendientes" value={pendingCount.count ?? contentReports.length} />
        <StatCard label="Confianza promedio 24 h" value={reports.length ? `${avgReliability}%` : "—"} />
      </section>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
        <h2 className="font-bold">Tendencia de las últimas 24 horas</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {reports.length} reportes en la ventana analizada. No son cifras oficiales.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {trend.map(({ level, count }) => (
            <div key={level} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className={`size-2 rounded-full ${CONGESTION_META[level].dot}`} />
                {CONGESTION_META[level].short}
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{count}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className={`h-full rounded-full ${CONGESTION_META[level].color}`}
                  style={{ width: `${reports.length ? (count / reports.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-ink-800">
          <h2 className="border-b border-slate-100 p-4 font-bold dark:border-white/10">Usuarios recientes</h2>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-ink-800 dark:text-slate-400">
                <tr>
                  <th className="p-2">Usuario</th>
                  <th className="p-2">Rol</th>
                  <th className="p-2">Reportes</th>
                  <th className="p-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.id} className="border-t border-slate-100 dark:border-white/10">
                    <td className="p-2">
                      <p className="font-semibold">{profile.display_name || profile.username}</p>
                      <p className="text-slate-500">@{profile.username}</p>
                    </td>
                    <td className="p-2">
                      {admin.role === "admin" && profile.id !== admin.id ? (
                        <form action={setUserRole}>
                          <input type="hidden" name="userId" value={profile.id} />
                          <select name="role" defaultValue={profile.role} className="rounded border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5">
                            {USER_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                          </select>
                          <button className="ml-1 text-brand-600 hover:underline">Guardar</button>
                        </form>
                      ) : (
                        <span className="capitalize">{profile.role}</span>
                      )}
                    </td>
                    <td className="p-2 tabular-nums">{profile.reports_count}</td>
                    <td className="p-2">
                      {admin.role === "admin" && profile.id !== admin.id ? (
                        <form action={setUserSuspension}>
                          <input type="hidden" name="userId" value={profile.id} />
                          <input type="hidden" name="suspended" value={profile.is_suspended ? "false" : "true"} />
                          <button className={profile.is_suspended ? "text-emerald-600 hover:underline" : "text-red-600 hover:underline"}>
                            {profile.is_suspended ? "Activar" : "Suspender"}
                          </button>
                        </form>
                      ) : (
                        <span>{profile.is_suspended ? "Suspendido" : "Activo"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-ink-800">
          <h2 className="border-b border-slate-100 p-4 font-bold dark:border-white/10">Reportes recientes</h2>
          <div className="max-h-[420px] overflow-auto">
            <ul className="divide-y divide-slate-100 dark:divide-white/10">
              {reports.slice(0, 40).map((report) => (
                <li key={report.id} className="p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{stationNames.get(report.station_id) ?? "Estación"}</span>
                    <span className="text-slate-500">{timeAgo(report.created_at)}</span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {CONGESTION_META[report.congestion_level].label} · confianza {report.reliability_score}
                    {report.incident_type && ` · ${report.incident_type}`}
                  </p>
                  {report.comment && <p className="mt-1 italic text-slate-500">“{stripHtml(report.comment)}”</p>}
                  <form action={setReportVisibility} className="mt-2">
                    <input type="hidden" name="reportId" value={report.id} />
                    <input type="hidden" name="hidden" value={report.is_hidden ? "false" : "true"} />
                    <button className="text-xs font-semibold text-red-600 hover:underline">
                      {report.is_hidden ? "Mostrar" : "Ocultar"}
                    </button>
                  </form>
                </li>
              ))}
              {reports.length === 0 && <li className="p-6 text-center text-sm text-slate-500">No hay reportes recientes.</li>}
            </ul>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
        <h2 className="font-bold">Denuncias pendientes</h2>
        {contentReports.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">No hay denuncias pendientes.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {contentReports.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">
                <div>
                  <p>{stripHtml(item.reason)}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(item.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <form action={resolveContentReport}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="status" value="resolved" />
                    <button className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">Confirmar</button>
                  </form>
                  <form action={resolveContentReport}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="status" value="dismissed" />
                    <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-white/20">Desestimar</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
        <h2 className="font-bold">Estaciones</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {stations.map((station) => (
            <form key={station.id} action={updateStation} className="space-y-2 rounded-xl border border-slate-100 p-3 text-xs dark:border-white/10">
              <input type="hidden" name="id" value={station.id} />
              <label className="block font-semibold">
                Nombre
                <input name="name" defaultValue={station.name} className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="block">
                Distrito
                <input name="district" defaultValue={station.district} className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="block">
                Dirección
                <input name="address" defaultValue={station.address} className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="is_active" value="true" defaultChecked={station.is_active} className="accent-emerald-600" />
                Activa
              </label>
              <button className="rounded-lg bg-brand-600 px-3 py-1.5 font-bold text-white hover:bg-brand-700">Guardar</button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

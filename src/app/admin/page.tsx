import type { Metadata } from "next";
import Link from "next/link";
import { Filter, ShieldCheck } from "lucide-react";
import {
  auditActionLabel,
  buildDailyTrend,
  percentage,
  reportLifecycle,
  resolveAdminRange,
  type SearchParams,
} from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { CONGESTION_META } from "@/lib/constants";
import { recentReportCutoff } from "@/lib/congestion";
import { formatDateTime } from "@/lib/format";
import { signReportImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { CongestionLevel } from "@/lib/types";
import { Badge, EmptyState, Section, StatCard } from "@/app/admin/_components/ui";

export const metadata: Metadata = { title: "Resumen" };
export const dynamic = "force-dynamic";

type JoinedReport = {
  id: string;
  created_at: string;
  station_id: string;
  congestion_level: Exclude<CongestionLevel, "gray">;
  is_hidden: boolean;
  reliability_score: number;
  stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
};

type StationRow = { id: string; name: string; slug: string };

type AuditRow = {
  id: string;
  action: string;
  target_type: string | null;
  target_label: string | null;
  reason: string | null;
  actor_email: string | null;
  created_at: string;
};

type ImageRow = {
  id: string;
  storage_path: string;
  moderation_status: string;
  created_at: string;
  reports:
    | { stations: { name: string } | Array<{ name: string }> | null }
    | Array<{ stations: { name: string } | Array<{ name: string }> | null }>
    | null;
};

function stationOf(report: JoinedReport): { name: string; slug: string } | null {
  return Array.isArray(report.stations) ? report.stations[0] ?? null : report.stations;
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const range = resolveAdminRange(params);
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    return <EmptyState>Falta configurar Supabase. Revisa las variables públicas del proyecto.</EmptyState>;
  }

  const cutoff = recentReportCutoff();

  let reportsQuery = supabase
    .from("reports")
    .select(
      "id, created_at, station_id, congestion_level, is_hidden, reliability_score, stations(name, slug)",
    )
    .gte("created_at", range.fromIso)
    .lte("created_at", range.toIso)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (range.stationId) reportsQuery = reportsQuery.eq("station_id", range.stationId);

  const [
    usersTotal,
    usersActive,
    usersSuspended,
    reportsTotal,
    reportsLive,
    reportsRetired,
    complaintsPending,
    imagesHidden,
    stationsResult,
    reportsResult,
    auditResult,
    hiddenImagesResult,
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_suspended", false),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_suspended", true),
    supabase.from("reports").select("id", { count: "exact", head: true }),
    supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .eq("is_hidden", false)
      .gte("created_at", cutoff),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("is_hidden", true),
    supabase.from("content_reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("report_images")
      .select("id", { count: "exact", head: true })
      .eq("moderation_status", "hidden"),
    supabase.from("stations").select("id, name, slug").order("order_index", { ascending: true }),
    reportsQuery,
    supabase
      .from("admin_audit_log")
      .select("id, action, target_type, target_label, reason, actor_email, created_at")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("report_images")
      .select("id, storage_path, moderation_status, created_at, reports(stations(name))")
      .eq("moderation_status", "hidden")
      .order("created_at", { ascending: false })
      .limit(4),
  ]);

  const stations = (stationsResult.data ?? []) as StationRow[];
  const reports = (reportsResult.data ?? []) as unknown as JoinedReport[];
  const audit = (auditResult.data ?? []) as AuditRow[];
  const hiddenImages = (hiddenImagesResult.data ?? []) as unknown as ImageRow[];

  const trend = buildDailyTrend(reports, range);
  const maxTrend = Math.max(1, ...trend.map((day) => day.total));
  const lifecycleCounts = reports.reduce(
    (acc, report) => {
      acc[reportLifecycle(report, cutoff)] += 1;
      return acc;
    },
    { vigente: 0, retirado: 0, vencido: 0 },
  );

  const congestion = (["green", "yellow", "orange", "red"] as const).map((level) => ({
    level,
    count: reports.filter((report) => report.congestion_level === level).length,
  }));

  const stationStats = new Map<string, { name: string; slug: string; total: number; high: number; hidden: number }>();
  for (const report of reports) {
    const station = stationOf(report);
    if (!station) continue;
    const current = stationStats.get(report.station_id) ?? {
      name: station.name,
      slug: station.slug,
      total: 0,
      high: 0,
      hidden: 0,
    };
    current.total += 1;
    if (report.congestion_level === "orange" || report.congestion_level === "red") current.high += 1;
    if (report.is_hidden) current.hidden += 1;
    stationStats.set(report.station_id, current);
  }
  const topStations = [...stationStats.values()].sort((a, b) => b.total - a.total).slice(0, 8);

  const signedHiddenImages = await signReportImages(
    supabase,
    hiddenImages.map((image) => image.storage_path),
    600,
  );

  const avgReliability = reports.length
    ? Math.round(reports.reduce((sum, report) => sum + report.reliability_score, 0) / reports.length)
    : 0;

  return (
    <div className="space-y-6">
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800"
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <Filter size={16} /> Filtros
        </span>
        <label className="text-xs font-medium">
          Desde
          <input
            type="date"
            name="from"
            defaultValue={range.from}
            className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5"
          />
        </label>
        <label className="text-xs font-medium">
          Hasta
          <input
            type="date"
            name="to"
            defaultValue={range.to}
            className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5"
          />
        </label>
        <label className="text-xs font-medium">
          Estación
          <select
            name="station"
            defaultValue={range.stationId ?? ""}
            className="mt-1 block min-w-48 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5"
          >
            <option value="">Todas</option>
            {stations.map((station) => (
              <option key={station.id} value={station.id}>
                {station.name}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
          Aplicar
        </button>
        <Link href="/admin" className="px-2 py-2 text-sm font-semibold text-slate-500 hover:underline">
          Restablecer
        </Link>
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
          {range.days} día(s) · {reports.length} reporte(s) en el rango
        </span>
      </form>

      <section aria-label="Indicadores de usuarios" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Usuarios totales" value={usersTotal.count ?? 0} />
        <StatCard label="Usuarios activos" value={usersActive.count ?? 0} tone="success" />
        <StatCard label="Usuarios suspendidos" value={usersSuspended.count ?? 0} tone="warning" />
        <StatCard
          label="Denuncias pendientes"
          value={complaintsPending.count ?? 0}
          tone={(complaintsPending.count ?? 0) > 0 ? "danger" : "default"}
        />
      </section>

      <section aria-label="Indicadores de reportes" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Reportes totales" value={reportsTotal.count ?? 0} />
        <StatCard label="Reportes vigentes" value={reportsLive.count ?? 0} tone="success" />
        <StatCard label="Reportes retirados" value={reportsRetired.count ?? 0} tone="warning" />
        <StatCard
          label="Imágenes retiradas"
          value={imagesHidden.count ?? 0}
          tone={(imagesHidden.count ?? 0) > 0 ? "warning" : "default"}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section
          title="Actividad diaria"
          description={`Reportes publicados entre ${range.from} y ${range.to}. La barra clara indica congestión alta.`}
        >
          {trend.length === 0 ? (
            <EmptyState>No hay días para graficar.</EmptyState>
          ) : (
            <div className="flex h-56 items-end gap-1.5">
              {trend.map((day) => {
                const height = Math.max(4, Math.round((day.total / maxTrend) * 100));
                const highHeight = day.total > 0 ? Math.round((day.high / day.total) * 100) : 0;
                return (
                  <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${day.date}: ${day.total} reportes, ${day.high} de congestión alta`}>
                    <span className="text-[10px] tabular-nums text-slate-500">{day.total || ""}</span>
                    <div className="relative flex w-full flex-1 items-end rounded-md bg-slate-100 dark:bg-white/5">
                      <div
                        className="relative w-full rounded-md bg-brand-500/80"
                        style={{ height: `${height}%` }}
                      >
                        <div
                          className="absolute bottom-0 w-full rounded-md bg-red-500"
                          style={{ height: `${highHeight}%` }}
                        />
                      </div>
                    </div>
                    <span className="truncate text-[9px] text-slate-400">{day.label}</span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span><span className="mr-1 inline-block size-2 rounded-full bg-brand-500" /> Reportes</span>
            <span><span className="mr-1 inline-block size-2 rounded-full bg-red-500" /> Naranja/rojo</span>
            <span>Confianza promedio del rango: <strong>{reports.length ? `${avgReliability}%` : "—"}</strong></span>
          </div>
        </Section>

        <Section title="Estado de los reportes del rango" description="Vigente: visible y con menos de 30 minutos. Retirado: oculto por moderación.">
          <div className="space-y-3">
            {(["vigente", "retirado", "vencido"] as const).map((status) => (
              <div key={status} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold capitalize">{status}</span>
                  <span className="tabular-nums">{lifecycleCounts[status]}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className={
                      status === "vigente"
                        ? "h-full rounded-full bg-emerald-500"
                        : status === "retirado"
                          ? "h-full rounded-full bg-amber-500"
                          : "h-full rounded-full bg-slate-400"
                    }
                    style={{ width: `${percentage(lifecycleCounts[status], reports.length)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {congestion.map(({ level, count }) => (
              <div key={level} className="rounded-xl border border-slate-100 p-2.5 text-xs dark:border-white/10">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className={`size-2 rounded-full ${CONGESTION_META[level].dot}`} />
                  {CONGESTION_META[level].short}
                </span>
                <p className="mt-1 text-lg font-bold tabular-nums">{count}</p>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Estaciones más congestionadas" description="Ordenadas por cantidad de reportes dentro del rango y filtros actuales.">
          {topStations.length === 0 ? (
            <EmptyState>No hay reportes para las estaciones del rango.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-96 text-left text-xs">
                <thead className="text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="pb-2">Estación</th>
                    <th className="pb-2 text-right">Reportes</th>
                    <th className="pb-2 text-right">Alta</th>
                    <th className="pb-2 text-right">Retirados</th>
                    <th className="pb-2 pl-4">Participación</th>
                  </tr>
                </thead>
                <tbody>
                  {topStations.map((station) => (
                    <tr key={station.slug} className="border-t border-slate-100 dark:border-white/10">
                      <td className="py-2 font-semibold">
                        <Link href={`/estaciones/${station.slug}`} className="hover:text-brand-600">
                          {station.name}
                        </Link>
                      </td>
                      <td className="py-2 text-right tabular-nums">{station.total}</td>
                      <td className="py-2 text-right tabular-nums text-amber-600">{station.high}</td>
                      <td className="py-2 text-right tabular-nums text-red-600">{station.hidden}</td>
                      <td className="py-2 pl-4">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-brand-500"
                            style={{ width: `${percentage(station.total, reports.length)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section
          title="Auditoría reciente"
          description="Últimas acciones administrativas registradas por la base de datos."
          action={<Link href="/admin/auditoria" className="text-xs font-semibold text-brand-600 hover:underline">Ver todo</Link>}
        >
          {audit.length === 0 ? (
            <EmptyState>Sin acciones registradas.</EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {audit.map((item) => (
                <li key={item.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-white/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{auditActionLabel(item.action)}</span>
                    <Badge tone="brand">{item.target_type ?? "sistema"}</Badge>
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {item.target_label ?? "—"} · {formatDateTime(item.created_at)}
                  </p>
                  {item.reason && <p className="mt-1 italic text-slate-500">“{item.reason}”</p>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {hiddenImages.length > 0 && (
        <Section
          title="Imágenes retiradas recientemente"
          description="Las fotografías se muestran con URL firmada temporal solo para revisión del administrador."
          action={<Link href="/admin/imagenes" className="text-xs font-semibold text-brand-600 hover:underline">Gestionar imágenes</Link>}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {hiddenImages.map((image) => {
              const report = Array.isArray(image.reports) ? image.reports[0] : image.reports;
              const station = report ? (Array.isArray(report.stations) ? report.stations[0] : report.stations) : null;
              const url = signedHiddenImages[image.storage_path];
              return (
                <div key={image.id} className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={`Imagen retirada de ${station?.name ?? "estación"}`} className="h-28 w-full object-cover" />
                  ) : (
                    <div className="grid h-28 place-items-center bg-slate-100 text-xs text-slate-500 dark:bg-white/5">
                      Sin vista previa
                    </div>
                  )}
                  <p className="p-2 text-[11px] font-semibold">{station?.name ?? "Estación"}</p>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck size={14} /> Sesión verificada como {admin.email}. Los conteos de usuarios se
        calculan en el servidor y las acciones administrativas pasan por RPC auditadas.
      </p>
    </div>
  );
}

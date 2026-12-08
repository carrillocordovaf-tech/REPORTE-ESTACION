import type { Metadata } from "next";
import Link from "next/link";
import { Filter } from "lucide-react";
import { setReportVisibility } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import { REPORT_STATUS_LABELS, reportLifecycle, resolveAdminRange, type SearchParams } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { CONGESTION_META } from "@/lib/constants";
import { recentReportCutoff } from "@/lib/congestion";
import { formatDateTime, stripHtml } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { CongestionLevel } from "@/lib/types";

export const metadata: Metadata = { title: "Reportes" };
export const dynamic = "force-dynamic";

type JoinedReport = {
  id: string;
  user_id: string;
  created_at: string;
  congestion_level: Exclude<CongestionLevel, "gray">;
  people_count: number;
  queue_length_m: number;
  wait_minutes: string;
  direction: string;
  incident_type: string | null;
  comment: string | null;
  is_hidden: boolean;
  hidden_reason: string | null;
  hidden_at: string | null;
  reliability_score: number;
  confirmations_count: number;
  contradictions_count: number;
  stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
  profiles:
    | { username: string; display_name: string | null }
    | Array<{ username: string; display_name: string | null }>
    | null;
  report_images: Array<{ id: string; moderation_status: string }> | null;
};

type StationRow = { id: string; name: string };

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const range = resolveAdminRange(params, 30);
  const status = first(params.status);
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  let reportsQuery = supabase
    .from("reports")
    .select(
      "id, user_id, created_at, congestion_level, people_count, queue_length_m, wait_minutes, direction, incident_type, comment, is_hidden, hidden_reason, hidden_at, reliability_score, confirmations_count, contradictions_count, stations(name, slug), profiles(username, display_name), report_images(id, moderation_status)",
    )
    .gte("created_at", range.fromIso)
    .lte("created_at", range.toIso)
    .order("created_at", { ascending: false })
    .limit(300);

  if (range.stationId) reportsQuery = reportsQuery.eq("station_id", range.stationId);
  if (status === "retirado") reportsQuery = reportsQuery.eq("is_hidden", true);
  if (status === "vigente" || status === "vencido") reportsQuery = reportsQuery.eq("is_hidden", false);

  const [{ data: rawReports }, { data: rawStations }] = await Promise.all([
    reportsQuery,
    supabase.from("stations").select("id, name").order("order_index", { ascending: true }),
  ]);

  const reports = (rawReports ?? []) as unknown as JoinedReport[];
  const stations = (rawStations ?? []) as StationRow[];
  const cutoff = recentReportCutoff();

  const visibleReports = reports.filter((report) => {
    if (!status || status === "all") return true;
    return reportLifecycle(report, cutoff) === status;
  });

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800"
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><Filter size={16} /> Filtros</span>
        <label className="text-xs font-medium">
          Desde
          <input type="date" name="from" defaultValue={range.from} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-xs font-medium">
          Hasta
          <input type="date" name="to" defaultValue={range.to} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-xs font-medium">
          Estación
          <select name="station" defaultValue={range.stationId ?? ""} className="mt-1 block min-w-44 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5">
            <option value="">Todas</option>
            {stations.map((station) => <option key={station.id} value={station.id}>{station.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">
          Estado
          <select name="status" defaultValue={status || "all"} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5">
            <option value="all">Todos</option>
            <option value="vigente">Vigentes</option>
            <option value="retirado">Retirados</option>
            <option value="vencido">Vencidos</option>
          </select>
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">Aplicar</button>
        <Link href="/admin/reportes" className="px-2 py-2 text-sm font-semibold text-slate-500 hover:underline">Restablecer</Link>
      </form>

      <Section
        title={`Reportes (${visibleReports.length})`}
        description="El retiro exige un motivo y queda registrado en la auditoría. Restaurar vuelve a mostrar el reporte si sigue dentro de la ventana de 30 minutos."
      >
        {visibleReports.length === 0 ? (
          <EmptyState>No hay reportes con estos filtros.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {visibleReports.map((report) => {
              const station = Array.isArray(report.stations) ? report.stations[0] : report.stations;
              const profile = Array.isArray(report.profiles) ? report.profiles[0] : report.profiles;
              const lifecycle = reportLifecycle(report, cutoff);
              const images = report.report_images ?? [];

              return (
                <li key={report.id} className="rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {station ? (
                          <Link href={`/estaciones/${station.slug}`} className="hover:text-brand-600">{station.name}</Link>
                        ) : "Estación"}
                        <Badge tone={lifecycle === "vigente" ? "success" : lifecycle === "retirado" ? "danger" : "neutral"}>
                          {REPORT_STATUS_LABELS[lifecycle]}
                        </Badge>
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${CONGESTION_META[report.congestion_level].text}`}>
                          <span className={`size-2 rounded-full ${CONGESTION_META[report.congestion_level].dot}`} />
                          {CONGESTION_META[report.congestion_level].short}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {profile?.display_name || profile?.username || "Pasajero"} · {formatDateTime(report.created_at)} · confianza {report.reliability_score}% · {report.confirmations_count} confirmaciones / {report.contradictions_count} contradicciones
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {report.people_count} personas · {report.queue_length_m} m de cola · espera {report.wait_minutes} · {report.direction === "north" ? "norte" : "sur"}
                        {report.incident_type ? ` · ${report.incident_type}` : ""}
                        {images.length > 0 ? ` · ${images.length} imagen(es)` : ""}
                      </p>
                      {report.comment && <p className="mt-2 italic text-slate-600 dark:text-slate-300">“{stripHtml(report.comment)}”</p>}
                      {report.is_hidden && (
                        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-200">
                          Retirado {formatDateTime(report.hidden_at)}: {report.hidden_reason ?? "Sin motivo registrado"}
                        </p>
                      )}
                    </div>

                    <div className="w-full sm:w-64">
                      {report.is_hidden ? (
                        <form action={setReportVisibility} className="space-y-2">
                          <input type="hidden" name="reportId" value={report.id} />
                          <input type="hidden" name="hidden" value="false" />
                          <input type="hidden" name="redirectTo" value="/admin/reportes" />
                          <ConfirmSubmit
                            message="¿Restaurar este reporte? Volverá a mostrarse si está dentro de la ventana vigente."
                            className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            Restaurar reporte
                          </ConfirmSubmit>
                        </form>
                      ) : (
                        <form action={setReportVisibility} className="space-y-2">
                          <input type="hidden" name="reportId" value={report.id} />
                          <input type="hidden" name="hidden" value="true" />
                          <input type="hidden" name="redirectTo" value="/admin/reportes" />
                          <input
                            name="reason"
                            required
                            minLength={5}
                            maxLength={500}
                            placeholder="Motivo del retiro (obligatorio)"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                          />
                          <ConfirmSubmit
                            message="¿Retirar este reporte? Se ocultará del sitio público y quedará auditado."
                            className="w-full rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                          >
                            Retirar reporte
                          </ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

import { AlertTriangle, ArrowRight, Clock3, MapPin, MessageSquare, PlusSquare, ShieldCheck, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CongestionBadge } from "@/components/congestion-badge";
import { ReportVoteButtons } from "@/components/report-vote-buttons";
import { CONGESTION_META, DIRECTION_META, WAIT_META } from "@/lib/constants";
import { aggregateStationStatus, normalizeWaitLabel } from "@/lib/congestion";
import { formatDateTime, stripHtml, timeAgo } from "@/lib/format";
import { adjacentStations } from "@/lib/stations";
import type { CongestionLevel, Direction, Station, WaitBucket } from "@/lib/types";

export type StationReportView = {
  id: string;
  userLabel: string;
  createdAt: string;
  level: Exclude<CongestionLevel, "gray">;
  wait: WaitBucket;
  people: number;
  queue: number;
  direction: Direction;
  incident: string | null;
  comment: string | null;
  score: number;
  confirmations: number;
  contradictions: number;
  photos: string[];
  myVote: 1 | -1 | null;
};

export function StationDetail({
  station,
  reports,
  canVote,
  isConfigured,
}: {
  station: Station;
  reports: StationReportView[];
  canVote: boolean;
  isConfigured: boolean;
}) {
  const status = aggregateStationStatus(station.id, reportsToAggregate(reports));
  const meta = CONGESTION_META[status.level];
  const neighbors = adjacentStations(station.slug);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <nav className="mb-4 text-xs text-slate-500 dark:text-slate-400">
        <Link href="/estaciones" className="hover:underline">Estaciones</Link>
        <span className="mx-2">/</span>
        <span>{station.name}</span>
      </nav>

      <header className="relative overflow-hidden rounded-3xl bg-ink-900 p-6 text-white sm:p-8">
        <div className={`absolute inset-x-0 top-0 h-1.5 ${meta.color}`} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-400">
              Línea 1 · Estación {station.order_index} de 26
            </p>
            <h1 className="mt-2 text-3xl font-bold">{station.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-300">
              <MapPin size={15} /> {station.district} · {station.address}
            </p>
          </div>
          <CongestionBadge level={status.level} large />
        </div>

        <div className="mt-6 grid gap-3 text-sm sm:grid-cols-4">
          <HeaderStat label="Estado reportado" value={meta.label} />
          <HeaderStat label="Espera estimada" value={normalizeWaitLabel(status.waitMinutes)} />
          <HeaderStat label="Último reporte" value={timeAgo(status.lastReportAt)} />
          <HeaderStat label="Reportes vigentes" value={String(status.reportCount)} />
        </div>

        {status.hasIncident && (
          <p className="mt-5 flex items-center gap-2 rounded-xl bg-red-500/15 px-4 py-3 text-sm font-medium text-red-200">
            <AlertTriangle size={17} /> Incidencia reportada por pasajeros en los últimos minutos.
          </p>
        )}
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={`/reportar?station=${station.slug}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
          <PlusSquare size={17} /> Reportar esta estación
        </Link>
        <Link href={`/chat?station=${station.slug}`} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          <MessageSquare size={17} /> Chat de la estación
        </Link>
      </div>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Reportes recientes</h2>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">
              Ventana de {30} minutos
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Información aportada por pasajeros. La espera es una estimación, no un tiempo oficial.
          </p>

          {!isConfigured && (
            <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              Aún no hay conexión con Supabase, por lo que no existen reportes que mostrar. No se muestra un estado inventado.
            </p>
          )}

          {reports.length === 0 && isConfigured ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No hay reportes recientes. Puedes ser la primera persona en informar del estado de esta estación.
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {reports.map((report) => (
                <li key={report.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-ink-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CongestionBadge level={report.level} />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(report.createdAt)} · {timeAgo(report.createdAt)}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      por {report.userLabel}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-4">
                    <DetailStat icon={<Clock3 size={14} />} label="Espera" value={WAIT_META[report.wait]} />
                    <DetailStat icon={<Users size={14} />} label="Personas" value={`${report.people} aprox.`} />
                    <DetailStat icon={<ArrowRight size={14} />} label="Cola" value={`${report.queue} m aprox.`} />
                    <DetailStat icon={<ShieldCheck size={14} />} label="Dirección" value={DIRECTION_META[report.direction]} />
                  </dl>

                  {report.incident && (
                    <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                      <AlertTriangle size={14} /> {report.incident}
                    </p>
                  )}

                  {report.comment && (
                    <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">“{stripHtml(report.comment)}”</p>
                  )}

                  {report.photos.length > 0 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto">
                      {report.photos.map((photo) => (
                        <Image
                          key={photo}
                          src={photo}
                          alt={`Foto del reporte en ${station.name}`}
                          width={240}
                          height={180}
                          className="h-28 w-40 shrink-0 rounded-lg object-cover"
                        />
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/10">
                    <ReportVoteButtons
                      reportId={report.id}
                      slug={station.slug}
                      confirmations={report.confirmations}
                      contradictions={report.contradictions}
                      initialVote={report.myVote}
                      canVote={canVote}
                    />
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      Confianza
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${report.score}%` }} />
                      </span>
                      <span className="tabular-nums">{report.score}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
            <h2 className="font-bold">Cómo se calcula</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Se ponderan los reportes de los últimos 30 minutos según su antigüedad, confirmaciones,
              contradicciones y trayectoria del usuario. Si no hay reportes, el estado es
              <strong> «sin información»</strong>.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
            <h2 className="font-bold">Rutas alternativas</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Estaciones vecinas de la Línea 1.</p>
            <ul className="mt-3 space-y-2">
              {neighbors.map((neighbor) => (
                <li key={neighbor.slug}>
                  <Link href={`/estaciones/${neighbor.slug}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10">
                    {neighbor.name} <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-ink-900 p-5 text-xs text-slate-300">
            <p className="font-semibold text-white">Aviso independiente</p>
            <p className="mt-2">
              Reporte Estación no es un canal oficial del Metro de Lima y Callao ni de la ATU. Los tiempos son estimaciones de pasajeros.
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}

function HeaderStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-4 py-3">
      <dt className="text-[11px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}

function DetailStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-slate-400">{icon} {label}</dt>
      <dd className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">{value}</dd>
    </div>
  );
}

function reportsToAggregate(reports: StationReportView[]) {
  return reports.map((report) => ({
    id: report.id,
    station_id: "",
    user_id: "",
    congestion_level: report.level,
    people_count: report.people,
    queue_length_m: report.queue,
    wait_minutes: report.wait,
    direction: report.direction,
    incident_type: report.incident,
    comment: report.comment,
    created_at: report.createdAt,
    confirmations_count: report.confirmations,
    contradictions_count: report.contradictions,
    reliability_score: report.score,
    is_hidden: false,
  }));
}

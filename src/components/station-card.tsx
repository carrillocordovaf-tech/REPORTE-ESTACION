import { Clock3, MessageSquare, Users } from "lucide-react";
import Link from "next/link";
import { CongestionBadge } from "@/components/congestion-badge";
import { FavoriteButton } from "@/components/favorite-button";
import { normalizeWaitLabel } from "@/lib/congestion";
import { CONGESTION_META, WAIT_META } from "@/lib/constants";
import { timeAgo } from "@/lib/format";
import type { Station, StationStatus } from "@/lib/types";

export function StationCard({
  station,
  status,
  favorite = false,
}: {
  station: Station;
  status: StationStatus;
  favorite?: boolean;
}) {
  const meta = CONGESTION_META[status.level];

  return (
    <article className="group relative flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-ink-800">
      <div className={`absolute inset-x-0 top-0 h-1 rounded-t-2xl ${meta.color}`} />

      <div className="flex items-start justify-between gap-2 pt-1">
        <div>
          <Link href={`/estaciones/${station.slug}`} className="text-base font-semibold hover:text-brand-600 hover:underline dark:hover:text-brand-400">
            {station.name}
          </Link>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{station.district}</p>
        </div>
        <FavoriteButton stationId={station.id} initialFavorite={favorite} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <CongestionBadge level={status.level} />
        {status.hasIncident && (
          <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
            Incidencia reportada
          </span>
        )}
      </div>

      <p className={`text-sm font-medium ${meta.text}`}>{meta.label}</p>

      <dl className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-1.5">
          <Clock3 size={14} className="text-slate-400" />
          <dt className="sr-only">Espera estimada</dt>
          <dd>{status.waitMinutes ? WAIT_META[status.waitMinutes] : "Sin estimación"}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Users size={14} className="text-slate-400" />
          <dt className="sr-only">Personas aproximadas</dt>
          <dd>{status.peopleCount ?? "—"} aprox.</dd>
        </div>
      </dl>

      <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
        <span>{timeAgo(status.lastReportAt)}</span>
        <span className="flex items-center gap-1">
          <MessageSquare size={12} /> {status.reportCount} reportes
        </span>
      </div>

      <div className="flex gap-2">
        <Link
          href={`/reportar?station=${station.slug}`}
          className="flex-1 rounded-lg bg-brand-600 px-3 py-2 text-center text-xs font-semibold text-white transition hover:bg-brand-700"
        >
          Reportar
        </Link>
        <Link
          href={`/chat?station=${station.slug}`}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
        >
          Chat
        </Link>
      </div>

      <span className="sr-only">{normalizeWaitLabel(status.waitMinutes)}</span>
    </article>
  );
}

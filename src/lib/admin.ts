import { endOfDay, format, startOfDay, subDays } from "date-fns";

export type SearchParams = Record<string, string | string[] | undefined>;

export type AdminRange = {
  from: string;
  to: string;
  fromIso: string;
  toIso: string;
  stationId: string | null;
  days: number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function parseDay(value: string): Date | null {
  if (!DATE_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function resolveAdminRange(params: SearchParams, defaultDays = 7): AdminRange {
  const today = startOfDay(new Date());
  const requestedFrom = parseDay(first(params.from));
  const requestedTo = parseDay(first(params.to));

  let from = requestedFrom ?? subDays(today, defaultDays - 1);
  let to = requestedTo ?? today;

  if (from.getTime() > to.getTime()) {
    const swap = from;
    from = to;
    to = swap;
  }

  // Evita rangos desmesurados que bloqueen el panel.
  const maxFrom = subDays(to, 365);
  if (from.getTime() < maxFrom.getTime()) from = maxFrom;

  const stationId = first(params.station);
  const days = Math.max(1, Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000) + 1);

  return {
    from: format(from, "yyyy-MM-dd"),
    to: format(to, "yyyy-MM-dd"),
    fromIso: startOfDay(from).toISOString(),
    toIso: endOfDay(to).toISOString(),
    stationId: UUID_RE.test(stationId) ? stationId : null,
    days,
  };
}

export type DailyTrend = {
  date: string;
  label: string;
  total: number;
  high: number;
};

/** Serie diaria para el gráfico del panel, con un máximo de 31 días visibles. */
export function buildDailyTrend(
  reports: Array<{ created_at: string; congestion_level: string }>,
  range: Pick<AdminRange, "from" | "to">,
): DailyTrend[] {
  const to = parseDay(range.to) ?? startOfDay(new Date());
  const requestedFrom = parseDay(range.from) ?? subDays(to, 6);
  const from = startOfDay(requestedFrom).getTime() < subDays(to, 30).getTime()
    ? subDays(to, 30)
    : requestedFrom;

  const buckets = new Map<string, DailyTrend>();
  for (let cursor = startOfDay(from); cursor <= to; cursor = new Date(cursor.getTime() + 86_400_000)) {
    const key = format(cursor, "yyyy-MM-dd");
    buckets.set(key, { date: key, label: format(cursor, "dd/MM"), total: 0, high: 0 });
  }

  for (const report of reports) {
    const key = format(new Date(report.created_at), "yyyy-MM-dd");
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.total += 1;
    if (report.congestion_level === "orange" || report.congestion_level === "red") {
      bucket.high += 1;
    }
  }

  return [...buckets.values()];
}

export type ReportLifecycle = "vigente" | "retirado" | "vencido";

export function reportLifecycle(
  report: { is_hidden: boolean; created_at: string },
  cutoffIso: string,
): ReportLifecycle {
  if (report.is_hidden) return "retirado";
  return new Date(report.created_at).getTime() >= new Date(cutoffIso).getTime() ? "vigente" : "vencido";
}

export function percentage(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((value / total) * 100);
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  suspender_usuario: "Suspensión de usuario",
  rehabilitar_usuario: "Rehabilitación de usuario",
  retirar_reporte: "Retiro de reporte",
  restaurar_reporte: "Restauración de reporte",
  confirmar_denuncia: "Denuncia confirmada",
  desestimar_denuncia: "Denuncia desestimada",
  retirar_imagen: "Retiro de imagen",
  restaurar_imagen: "Restauración de imagen",
  retirar_mensaje_publico: "Retiro de mensaje público",
  actualizar_estacion: "Actualización de estación",
  actualizar_configuracion: "Actualización de configuración",
  auto_ocultar_reporte: "Ocultamiento automático",
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action.replaceAll("_", " ");
}

export const REPORT_STATUS_LABELS: Record<ReportLifecycle, string> = {
  vigente: "Vigente",
  retirado: "Retirado",
  vencido: "Vencido",
};

export const SETTING_KEYS = [
  "max_reports_per_10_minutes",
  "max_messages_per_minute",
  "auto_hide_contradictions",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export const SETTING_LIMITS: Record<SettingKey, { min: number; max: number; label: string }> = {
  max_reports_per_10_minutes: {
    min: 1,
    max: 20,
    label: "Reportes por usuario cada 10 minutos",
  },
  max_messages_per_minute: {
    min: 1,
    max: 120,
    label: "Mensajes por usuario cada minuto",
  },
  auto_hide_contradictions: {
    min: 1,
    max: 50,
    label: "Contradicciones para ocultar un reporte",
  },
};

import { CONGESTION_META, REPORT_WINDOW_MINUTES } from "@/lib/constants";
import type { CongestionLevel, Report, StationStatus, WaitBucket } from "@/lib/types";

export type ReliabilityInput = {
  createdAt: string;
  confirmations: number;
  contradictions: number;
  reporterReputation: number;
  now?: string | Date;
};

/**
 * Confiabilidad determinista (0-100). No es un dato oficial: pondera
 * antigüedad, confirmaciones, contradicciones y trayectoria del usuario.
 */
export function calculateReliability(input: ReliabilityInput): number {
  const now = input.now ? new Date(input.now).getTime() : Date.now();
  const ageMinutes = Math.max(0, (now - new Date(input.createdAt).getTime()) / 60_000);
  const base = 60;
  const confirmationBonus = Math.min(input.confirmations, 20) * 8;
  const contradictionPenalty = Math.min(input.contradictions, 20) * 10;
  const reputationBonus = Math.max(-20, Math.min(20, input.reporterReputation / 5));
  const agePenalty = Math.min(60, ageMinutes * 1.5);

  return Math.max(
    0,
    Math.min(100, Math.round(base + confirmationBonus - contradictionPenalty + reputationBonus - agePenalty)),
  );
}

/** Un reporte deja de representar el estado actual tras la ventana configurada. */
export function isReportCurrent(createdAt: string, now: string | Date = new Date()): boolean {
  const ageMinutes = (new Date(now).getTime() - new Date(createdAt).getTime()) / 60_000;
  return ageMinutes >= 0 && ageMinutes <= REPORT_WINDOW_MINUTES;
}

/** Fecha de corte para consultar solo reportes vigentes. */
export function recentReportCutoff(now: string | Date = new Date()): string {
  return new Date(new Date(now).getTime() - REPORT_WINDOW_MINUTES * 60_000).toISOString();
}

function levelFromRank(rank: number): CongestionLevel {
  if (rank >= 3.5) return "red";
  if (rank >= 2.5) return "orange";
  if (rank >= 1.5) return "yellow";
  if (rank > 0) return "green";
  return "gray";
}

/**
 * Agrega los reportes vigentes de una estación. Si no hay reportes dentro de
 * la ventana se devuelve explícitamente «sin información»: nunca se inventa
 * un estado.
 */
export function aggregateStationStatus(
  stationId: string,
  reports: Report[],
  now: string | Date = new Date(),
): StationStatus {
  const current = reports.filter(
    (report) =>
      report.station_id === stationId &&
      !report.is_hidden &&
      isReportCurrent(report.created_at, now),
  );

  if (current.length === 0) {
    return {
      stationId,
      level: "gray",
      waitMinutes: null,
      peopleCount: null,
      queueLengthM: null,
      lastReportAt: null,
      reportCount: 0,
      score: null,
      hasIncident: false,
    };
  }

  const totalWeight = current.reduce((sum, report) => sum + Math.max(report.reliability_score, 1), 0);
  const weightedRank = current.reduce(
    (sum, report) => sum + CONGESTION_META[report.congestion_level].rank * Math.max(report.reliability_score, 1),
    0,
  ) / totalWeight;

  const mostReliable = [...current].sort(
    (a, b) => b.reliability_score - a.reliability_score || b.created_at.localeCompare(a.created_at),
  )[0];
  const lastReportAt = current.reduce(
    (latest, report) => (report.created_at > latest ? report.created_at : latest),
    current[0].created_at,
  );

  const peopleAverage = Math.round(
    current.reduce((sum, report) => sum + report.people_count, 0) / current.length,
  );
  const queueAverage = Math.round(
    current.reduce((sum, report) => sum + report.queue_length_m, 0) / current.length,
  );

  return {
    stationId,
    level: levelFromRank(weightedRank),
    waitMinutes: mostReliable.wait_minutes as WaitBucket,
    peopleCount: peopleAverage,
    queueLengthM: queueAverage,
    lastReportAt,
    reportCount: current.length,
    score: Math.round(totalWeight / current.length),
    hasIncident: current.some((report) => Boolean(report.incident_type)),
  };
}

export function isHighCongestion(level: CongestionLevel): boolean {
  return level === "orange" || level === "red";
}

export function normalizeWaitLabel(bucket: WaitBucket | null): string {
  switch (bucket) {
    case "lt5":
      return "< 5 min";
    case "5-15":
      return "5–15 min";
    case "15-30":
      return "15–30 min";
    case "30-60":
      return "30–60 min";
    case "gt60":
      return "> 60 min";
    default:
      return "Sin estimación de pasajeros";
  }
}

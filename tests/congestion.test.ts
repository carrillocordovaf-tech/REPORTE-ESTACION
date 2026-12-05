import { describe, expect, it } from "vitest";
import {
  aggregateStationStatus,
  calculateReliability,
  isHighCongestion,
  isReportCurrent,
  normalizeWaitLabel,
  recentReportCutoff,
} from "@/lib/congestion";
import type { Report } from "@/lib/types";

const NOW = "2026-11-30T12:00:00.000Z";

function makeReport(overrides: Partial<Report> = {}): Report {
  return {
    id: crypto.randomUUID(),
    station_id: "estacion-1",
    user_id: "usuario-1",
    congestion_level: "yellow",
    people_count: 40,
    queue_length_m: 25,
    wait_minutes: "5-15",
    direction: "north",
    incident_type: null,
    comment: null,
    created_at: "2026-11-30T11:55:00.000Z",
    confirmations_count: 0,
    contradictions_count: 0,
    reliability_score: 60,
    is_hidden: false,
    ...overrides,
  };
}

describe("calculateReliability", () => {
  it("reduce la confianza con la antigüedad y las contradicciones", () => {
    const fresh = calculateReliability({
      createdAt: "2026-11-30T11:59:00.000Z",
      confirmations: 4,
      contradictions: 0,
      reporterReputation: 20,
      now: NOW,
    });
    const old = calculateReliability({
      createdAt: "2026-11-29T11:59:00.000Z",
      confirmations: 4,
      contradictions: 0,
      reporterReputation: 20,
      now: NOW,
    });
    const contradicted = calculateReliability({
      createdAt: "2026-11-30T11:59:00.000Z",
      confirmations: 4,
      contradictions: 3,
      reporterReputation: 20,
      now: NOW,
    });

    expect(fresh).toBeGreaterThan(old);
    expect(fresh).toBeGreaterThan(contradicted);
  });

  it("siempre devuelve un valor entre 0 y 100", () => {
    const score = calculateReliability({
      createdAt: "2020-01-01T00:00:00.000Z",
      confirmations: 1_000,
      contradictions: 1_000,
      reporterReputation: 10_000,
      now: NOW,
    });
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe("isReportCurrent", () => {
  it("acepta reportes dentro de la ventana y rechaza los antiguos", () => {
    expect(isReportCurrent("2026-11-30T11:31:00.000Z", NOW)).toBe(true);
    expect(isReportCurrent("2026-11-30T11:29:00.000Z", NOW)).toBe(false);
    expect(isReportCurrent("2026-11-30T12:05:00.000Z", NOW)).toBe(false);
  });
});

describe("recentReportCutoff", () => {
  it("devuelve exactamente el inicio de la ventana de 30 minutos", () => {
    expect(recentReportCutoff(NOW)).toBe("2026-11-30T11:30:00.000Z");
    expect(isReportCurrent(recentReportCutoff(NOW), NOW)).toBe(true);
  });
});

describe("aggregateStationStatus", () => {
  it("no inventa estado cuando no hay reportes vigentes", () => {
    const status = aggregateStationStatus("estacion-1", [makeReport({ created_at: "2026-11-29T12:00:00.000Z" })], NOW);
    expect(status).toMatchObject({
      level: "gray",
      reportCount: 0,
      lastReportAt: null,
      waitMinutes: null,
    });
  });

  it("ignora reportes ocultos", () => {
    const status = aggregateStationStatus(
      "estacion-1",
      [makeReport({ is_hidden: true, congestion_level: "red" })],
      NOW,
    );
    expect(status.level).toBe("gray");
  });

  it("pondera los reportes por confianza y detecta incidencias", () => {
    const status = aggregateStationStatus(
      "estacion-1",
      [
        makeReport({ congestion_level: "green", reliability_score: 10 }),
        makeReport({
          id: "reporte-alto",
          congestion_level: "red",
          reliability_score: 95,
          incident_type: "Tren fuera de servicio",
          wait_minutes: "30-60",
          created_at: "2026-11-30T11:58:00.000Z",
        }),
      ],
      NOW,
    );

    expect(status.level).toBe("red");
    expect(status.reportCount).toBe(2);
    expect(status.hasIncident).toBe(true);
    expect(status.waitMinutes).toBe("30-60");
  });
});

describe("utilidades de congestión", () => {
  it("clasifica solo naranja y rojo como alta congestión", () => {
    expect(isHighCongestion("red")).toBe(true);
    expect(isHighCongestion("orange")).toBe(true);
    expect(isHighCongestion("yellow")).toBe(false);
    expect(isHighCongestion("gray")).toBe(false);
  });

  it("devuelve etiquetas legibles para cada rango de espera", () => {
    expect(normalizeWaitLabel("lt5")).toBe("< 5 min");
    expect(normalizeWaitLabel("gt60")).toBe("> 60 min");
    expect(normalizeWaitLabel(null)).toContain("Sin estimación");
  });
});

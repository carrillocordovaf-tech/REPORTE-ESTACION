import { describe, expect, it } from "vitest";
import {
  buildDailyTrend,
  percentage,
  reportLifecycle,
  resolveAdminRange,
} from "@/lib/admin";
import { isPrimaryAdmin, isPrimaryAdminEmail, PRIMARY_ADMIN_EMAIL, PRIMARY_ADMIN_ID } from "@/lib/roles";

describe("filtros del panel administrativo", () => {
  it("resuelve un rango de fechas válido", () => {
    const range = resolveAdminRange({ from: "2026-12-01", to: "2026-12-03" });
    expect(range.from).toBe("2026-12-01");
    expect(range.to).toBe("2026-12-03");
    expect(range.days).toBe(3);
    expect(range.stationId).toBeNull();
  });

  it("intercambia fechas invertidas y descarta estaciones inválidas", () => {
    const range = resolveAdminRange({ from: "2026-12-10", to: "2026-12-01", station: "no-es-uuid" });
    expect(range.from).toBe("2026-12-01");
    expect(range.to).toBe("2026-12-10");
    expect(range.stationId).toBeNull();
  });

  it("limita rangos desmesurados a un año", () => {
    const range = resolveAdminRange({ from: "2020-01-01", to: "2026-12-08" });
    expect(range.days).toBeLessThanOrEqual(366);
  });
});

describe("gráfico y ciclo de vida de reportes", () => {
  const range = { from: "2026-12-01", to: "2026-12-03" };

  it("agrupa reportes por día e identifica congestión alta", () => {
    const trend = buildDailyTrend(
      [
        { created_at: "2026-12-01T10:00:00", congestion_level: "green" },
        { created_at: "2026-12-01T11:00:00", congestion_level: "red" },
        { created_at: "2026-12-03T09:00:00", congestion_level: "yellow" },
        { created_at: "2026-11-20T09:00:00", congestion_level: "red" },
      ],
      range,
    );

    expect(trend).toHaveLength(3);
    expect(trend[0]).toMatchObject({ date: "2026-12-01", total: 2, high: 1 });
    expect(trend[2]).toMatchObject({ date: "2026-12-03", total: 1, high: 0 });
  });

  it("clasifica vigente, retirado y vencido", () => {
    const cutoff = "2026-12-08T12:00:00.000Z";
    expect(reportLifecycle({ is_hidden: true, created_at: "2026-12-08T11:59:00.000Z" }, cutoff)).toBe("retirado");
    expect(reportLifecycle({ is_hidden: false, created_at: "2026-12-08T12:01:00.000Z" }, cutoff)).toBe("vigente");
    expect(reportLifecycle({ is_hidden: false, created_at: "2026-12-08T11:00:00.000Z" }, cutoff)).toBe("vencido");
  });

  it("calcula porcentajes sin dividir entre cero", () => {
    expect(percentage(0, 0)).toBe(0);
    expect(percentage(1, 4)).toBe(25);
    expect(percentage(3, 3)).toBe(100);
  });
});

describe("cuenta principal", () => {
  it("reconoce solo el correo principal sin distinguir mayúsculas", () => {
    expect(isPrimaryAdminEmail(PRIMARY_ADMIN_EMAIL)).toBe(true);
    expect(isPrimaryAdminEmail("  CARRILLOCORDOVAF@GMAIL.COM ")).toBe(true);
    expect(isPrimaryAdminEmail("otra@gmail.com")).toBe(false);
    expect(isPrimaryAdminEmail(null)).toBe(false);
  });

  it("exige UUID, rol admin y correo principal al mismo tiempo", () => {
    expect(
      isPrimaryAdmin({ id: PRIMARY_ADMIN_ID, role: "admin", email: PRIMARY_ADMIN_EMAIL }),
    ).toBe(true);
    expect(
      isPrimaryAdmin({ id: "otro-id", role: "admin", email: PRIMARY_ADMIN_EMAIL }),
    ).toBe(false);
    expect(
      isPrimaryAdmin({ id: PRIMARY_ADMIN_ID, role: "user", email: PRIMARY_ADMIN_EMAIL }),
    ).toBe(false);
    expect(
      isPrimaryAdmin({ id: PRIMARY_ADMIN_ID, role: "admin", email: "otra@gmail.com" }),
    ).toBe(false);
    expect(
      isPrimaryAdmin({ id: PRIMARY_ADMIN_ID, role: "moderator", email: PRIMARY_ADMIN_EMAIL }),
    ).toBe(false);
    expect(isPrimaryAdmin(null)).toBe(false);
  });
});

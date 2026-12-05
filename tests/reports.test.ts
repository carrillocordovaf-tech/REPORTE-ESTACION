import { describe, expect, it } from "vitest";
import { canDeleteReport } from "@/lib/reports";

const OWNER = "123e4567-e89b-12d3-a456-426614174000";
const OTHER = "123e4567-e89b-12d3-a456-426614174001";

describe("propiedad de reportes", () => {
  it("solo permite eliminar el reporte del usuario autenticado", () => {
    expect(canDeleteReport(OWNER, OWNER)).toBe(true);
    expect(canDeleteReport(OWNER, OTHER)).toBe(false);
    expect(canDeleteReport(OWNER, null)).toBe(false);
    expect(canDeleteReport(OWNER, undefined)).toBe(false);
    expect(canDeleteReport(null, OWNER)).toBe(false);
    expect(canDeleteReport(OWNER, "")).toBe(false);
  });
});

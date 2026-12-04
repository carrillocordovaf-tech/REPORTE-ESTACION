import { describe, expect, it } from "vitest";
import {
  adjacentStations,
  distanceKm,
  nearestStations,
  searchStations,
  STATION_SEEDS,
} from "@/lib/stations";

describe("catálogo de estaciones", () => {
  it("contiene 26 estaciones operativas en orden continuo", () => {
    expect(STATION_SEEDS).toHaveLength(26);
    expect(STATION_SEEDS[0].name).toBe("Bayóvar");
    expect(STATION_SEEDS[25].name).toBe("Villa El Salvador");
    expect(STATION_SEEDS.map((station) => station.order_index)).toEqual(
      Array.from({ length: 26 }, (_, index) => index + 1),
    );
  });

  it("no incluye estaciones futuras", () => {
    expect(STATION_SEEDS.some((station) => station.name.includes("Veintiocho"))).toBe(false);
  });

  it("busca sin distinguir acentos y reconoce el nombre alterno Arriola", () => {
    expect(searchStations("bayovar").map((station) => station.slug)).toContain("bayovar");
    expect(searchStations("MARIA").map((station) => station.slug)).toContain("maria-auxiliadora");
    expect(searchStations("arriola").map((station) => station.slug)).toEqual(["nicolas-arriola"]);
  });

  it("calcula distancias y devuelve las estaciones más cercanas", () => {
    expect(distanceKm(-12, -77, -12, -77)).toBe(0);
    const nearest = nearestStations(-12.065, -77.012, 2);
    expect(nearest).toHaveLength(2);
    expect(nearest[0].distance_km).toBeLessThanOrEqual(nearest[1].distance_km);
    expect(nearest[0].name).toBe("Gamarra");
  });

  it("sugiere estaciones vecinas para rutas alternativas", () => {
    const neighbors = adjacentStations("la-cultura").map((station) => station.slug);
    expect(neighbors).toEqual(["nicolas-arriola", "san-borja-sur"]);
  });
});

"use client";

import { Crosshair, MapPin } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { nearestStations } from "@/lib/stations";

type Nearby = { slug: string; name: string; district: string; distance_km: number };

export function NearbyStations() {
  const [nearby, setNearby] = useState<Nearby[] | null>(null);
  const [error, setError] = useState("");

  function findNearby() {
    setError("");
    if (!navigator.geolocation) {
      setError("Tu navegador no admite geolocalización.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const result = nearestStations(position.coords.latitude, position.coords.longitude, 3);
        setNearby(result.map(({ slug, name, district, distance_km }) => ({ slug, name, district, distance_km })));
      },
      () => setError("No se pudo obtener tu ubicación. Puedes buscar una estación manualmente."),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Estaciones cercanas</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Opcional. Tu ubicación se usa solo en este dispositivo y nunca se guarda ni se comparte.
          </p>
        </div>
        <button
          type="button"
          onClick={findNearby}
          className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-800 dark:bg-brand-600 dark:hover:bg-brand-500"
        >
          <Crosshair size={16} /> Usar mi ubicación
        </button>
      </div>

      {error && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>}

      {nearby && (
        <ul className="mt-4 space-y-2">
          {nearby.map((station) => (
            <li key={station.slug}>
              <Link
                href={`/estaciones/${station.slug}`}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10"
              >
                <span className="flex items-center gap-2">
                  <MapPin size={15} className="text-brand-600 dark:text-brand-400" />
                  {station.name}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {station.distance_km.toFixed(1)} km
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

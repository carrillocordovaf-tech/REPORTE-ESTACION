import type { Metadata } from "next";
import { NearbyStations } from "@/components/nearby-stations";
import { SetupNotice } from "@/components/setup-notice";
import { StationCard } from "@/components/station-card";
import { aggregateStationStatus } from "@/lib/congestion";
import { getFavorites, getStationStatuses, getStations } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { searchStations } from "@/lib/stations";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Estaciones de la Línea 1" };
export const dynamic = "force-dynamic";

export default async function EstacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const stations = await getStations();
  const statuses = await getStationStatuses(stations.map((station) => station.id));
  const supabase = await getSupabaseServerClient();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const favorites = await getFavorites(data.user?.id);

  const slugs = new Set(searchStations(q).map((station) => station.slug));
  const visible = stations.filter((station) => slugs.has(station.slug));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold">Estaciones de la Línea 1</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {stations.length} estaciones operativas, desde Bayóvar hasta Villa El Salvador.
      </p>

      {!isSupabaseConfigured() && <div className="mt-6"><SetupNotice /></div>}

      <form action="/estaciones" className="mt-6 flex gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o distrito…"
          aria-label="Buscar estación"
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 dark:border-white/10 dark:bg-white/5"
        />
        <button type="submit" className="rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
          Buscar
        </button>
      </form>

      <div className="mt-6">
        <NearbyStations />
      </div>

      {visible.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10">
          No se encontraron estaciones para «{q}».
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((station) => (
            <StationCard
              key={station.id}
              station={station}
              status={statuses[station.id] ?? aggregateStationStatus(station.id, [])}
              favorite={favorites.has(station.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

import { ArrowRight, MapPin, PlusSquare } from "lucide-react";
import Link from "next/link";
import { SetupNotice } from "@/components/setup-notice";
import { StationCard } from "@/components/station-card";
import { getFavorites, getStationStatuses, getStations } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { aggregateStationStatus } from "@/lib/congestion";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stations = await getStations();
  const statuses = await getStationStatuses(stations.map((station) => station.id));
  const supabase = await getSupabaseServerClient();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const favorites = await getFavorites(data.user?.id);
  const configured = isSupabaseConfigured();

  const favoriteStations = stations.filter((station) => favorites.has(station.id));
  const preview = stations.slice(0, 9);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl bg-ink-900 px-6 py-10 text-white sm:px-10">
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-400">Línea 1 · Metro de Lima</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">
            Conoce la congestión antes de llegar a la estación
          </h1>
          <p className="mt-3 text-sm text-slate-300 sm:text-base">
            Reportes de pasajeros, actualizados en tiempo real. Consulta sin iniciar sesión; para publicar
            reportes y mensajes necesitas una cuenta.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/reportar" className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-3 text-sm font-bold text-white hover:bg-brand-600">
              <PlusSquare size={18} /> Reportar una estación
            </Link>
            <Link href="/estaciones" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold hover:bg-white/10">
              <MapPin size={18} /> Ver estaciones <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {!configured && (
        <div className="mt-6">
          <SetupNotice />
        </div>
      )}

      {favoriteStations.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold">Tus estaciones favoritas</h2>
            <Link href="/estaciones" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">
              Ver todas
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteStations.map((station) => (
              <StationCard key={station.id} station={station} status={statuses[station.id] ?? aggregateStationStatus(station.id, [])} favorite />
            ))}
          </div>
        </section>
      )}

      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">Estado de las estaciones</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Priorizamos reportes recientes y confiables. Si no hay datos, se indica explícitamente.
            </p>
          </div>
          <Link href="/estaciones" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Buscar estación →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {preview.map((station) => (
            <StationCard
              key={station.id}
              station={station}
              status={statuses[station.id] ?? aggregateStationStatus(station.id, [])}
              favorite={favorites.has(station.id)}
            />
          ))}
        </div>
        {stations.length > preview.length && (
          <Link
            href="/estaciones"
            className="mt-6 block rounded-xl border border-slate-200 py-3 text-center text-sm font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
          >
            Mostrar las {stations.length} estaciones de la Línea 1
          </Link>
        )}
      </section>
    </div>
  );
}

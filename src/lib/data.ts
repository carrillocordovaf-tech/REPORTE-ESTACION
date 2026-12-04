import { REPORT_WINDOW_MINUTES } from "@/lib/constants";
import { aggregateStationStatus } from "@/lib/congestion";
import { STATION_SEEDS } from "@/lib/stations";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Report, Station, StationStatus } from "@/lib/types";

/** Catálogo local verificado; se usa también mientras Supabase no esté configurado. */
export function localStations(): Station[] {
  return STATION_SEEDS.map((station) => ({
    ...station,
    id: `local-${station.slug}`,
    line: "L1",
    is_active: true,
  }));
}

export async function getStations(): Promise<Station[]> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return localStations();

  const { data, error } = await supabase
    .from("stations")
    .select("id, slug, name, order_index, district, address, latitude, longitude, line, is_active")
    .order("order_index", { ascending: true });

  if (error || !data?.length) return localStations();
  return data as Station[];
}

export async function getStationStatuses(stationIds: string[]): Promise<Record<string, StationStatus>> {
  const supabase = await getSupabaseServerClient();
  if (!supabase || stationIds.length === 0) return {};

  const cutoff = new Date(Date.now() - REPORT_WINDOW_MINUTES * 60_000).toISOString();
  const { data, error } = await supabase
    .from("reports")
    .select(
      "id, station_id, user_id, congestion_level, people_count, queue_length_m, wait_minutes, direction, incident_type, comment, created_at, confirmations_count, contradictions_count, reliability_score, is_hidden",
    )
    .gte("created_at", cutoff)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error || !data) return {};

  const reports = data as Report[];
  return Object.fromEntries(
    stationIds.map((id) => [id, aggregateStationStatus(id, reports)]),
  );
}

export async function getFavorites(userId: string | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const supabase = await getSupabaseServerClient();
  if (!supabase) return new Set();
  const { data } = await supabase.from("favorites").select("station_id").eq("user_id", userId);
  return new Set((data ?? []).map((row) => row.station_id as string));
}

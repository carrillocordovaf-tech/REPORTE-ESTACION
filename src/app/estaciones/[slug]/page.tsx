import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  StationDetail,
  type StationReportView,
} from "@/components/station-detail";
import { recentReportCutoff } from "@/lib/congestion";
import { isSupabaseConfigured } from "@/lib/env";
import { STATION_SEEDS } from "@/lib/stations";
import { signReportImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Station } from "@/lib/types";

type JoinedReport = {
  id: string;
  user_id: string;
  congestion_level: "green" | "yellow" | "orange" | "red";
  people_count: number;
  queue_length_m: number;
  wait_minutes: StationReportView["wait"];
  direction: StationReportView["direction"];
  incident_type: string | null;
  comment: string | null;
  created_at: string;
  confirmations_count: number;
  contradictions_count: number;
  reliability_score: number;
  profiles: { username: string; display_name: string | null } | Array<{ username: string; display_name: string | null }> | null;
  report_images: Array<{ storage_path: string }> | null;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const seed = STATION_SEEDS.find((station) => station.slug === slug);
  return { title: seed ? seed.name : "Estación" };
}

export default async function StationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const configured = isSupabaseConfigured();
  const supabase = await getSupabaseServerClient();
  const seed = STATION_SEEDS.find((station) => station.slug === slug);

  let station: Station;
  let reports: StationReportView[] = [];
  let canVote = false;

  if (!supabase) {
    if (!seed) notFound();
    station = { ...seed, id: `local-${seed.slug}`, line: "L1", is_active: true };
  } else {
    const { data: stationRow, error: stationError } = await supabase
      .from("stations")
      .select("id, slug, name, order_index, district, address, latitude, longitude, line, is_active")
      .eq("slug", slug)
      .maybeSingle();

    if (stationRow) {
      station = stationRow as Station;
    } else if (seed && (stationError || !configured)) {
      station = { ...seed, id: `local-${seed.slug}`, line: "L1", is_active: true };
    } else {
      notFound();
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    canVote = Boolean(user);

    const cutoff = recentReportCutoff();
    const { data: rows } = await supabase
      .from("reports")
      .select(
        "id, user_id, congestion_level, people_count, queue_length_m, wait_minutes, direction, incident_type, comment, created_at, confirmations_count, contradictions_count, reliability_score, profiles(username, display_name), report_images(storage_path)",
      )
      .eq("station_id", station.id)
      .eq("is_hidden", false)
      .gte("created_at", cutoff)
      .order("created_at", { ascending: false })
      .limit(30);

    const joined = (rows ?? []) as unknown as JoinedReport[];
    const myVotes: Record<string, 1 | -1> = {};

    if (user && joined.length > 0) {
      const { data: voteRows } = await supabase
        .from("report_confirmations")
        .select("report_id, vote")
        .eq("user_id", user.id)
        .in(
          "report_id",
          joined.map((row) => row.id),
        );
      for (const vote of voteRows ?? []) {
        if (vote.vote === 1 || vote.vote === -1) {
          myVotes[vote.report_id as string] = vote.vote as 1 | -1;
        }
      }
    }

    const signedPhotos = await signReportImages(
      supabase,
      joined.flatMap((row) => (row.report_images ?? []).map((image) => image.storage_path)),
    );

    reports = joined.map((row) => {
      const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const photos = (row.report_images ?? [])
        .map((image) => signedPhotos[image.storage_path])
        .filter((url): url is string => Boolean(url));

      return {
        id: row.id,
        userLabel: profile?.display_name || profile?.username || "Pasajero",
        createdAt: row.created_at,
        level: row.congestion_level,
        wait: row.wait_minutes,
        people: row.people_count,
        queue: row.queue_length_m,
        direction: row.direction,
        incident: row.incident_type,
        comment: row.comment,
        score: row.reliability_score,
        confirmations: row.confirmations_count,
        contradictions: row.contradictions_count,
        photos,
        myVote: myVotes[row.id] ?? null,
      } satisfies StationReportView;
    });
  }

  return (
    <StationDetail
      station={station}
      reports={reports}
      canVote={canVote}
      isConfigured={configured}
    />
  );
}

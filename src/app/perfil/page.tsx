import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { isPrimaryAdmin } from "@/lib/roles";
import { signReportImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { MyReports, type MyReportView } from "@/app/perfil/my-reports";
import { ProfileForm } from "@/app/perfil/profile-form";
import type { CongestionLevel, WaitBucket } from "@/lib/types";

type JoinedOwnReport = {
  id: string;
  congestion_level: Exclude<CongestionLevel, "gray">;
  people_count: number;
  wait_minutes: WaitBucket;
  created_at: string;
  is_hidden: boolean;
  confirmations_count: number;
  contradictions_count: number;
  stations: { slug: string; name: string } | Array<{ slug: string; name: string }> | null;
  report_images: Array<{ storage_path: string }> | null;
};

export const metadata: Metadata = { title: "Mi perfil" };
export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const user = await requireUser("/perfil");
  const supabase = await getSupabaseServerClient();

  const { data: profile } = supabase
    ? await supabase
        .from("profiles")
        .select("username, display_name, avatar_url, role, reputation, reports_count, notification_prefs")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };

  const { data: favoriteRows } = supabase
    ? await supabase.from("favorites").select("stations(slug, name)").eq("user_id", user.id)
    : { data: [] };

  const favorites = (favoriteRows ?? []).flatMap((row) => {
    const station = Array.isArray(row.stations) ? row.stations[0] : row.stations;
    return station ? [{ slug: (station as { slug: string }).slug, name: (station as { name: string }).name }] : [];
  });

  let ownReports: MyReportView[] = [];

  if (supabase) {
    const { data: ownReportRows } = await supabase
      .from("reports")
      .select(
        "id, congestion_level, people_count, wait_minutes, created_at, is_hidden, confirmations_count, contradictions_count, stations(slug, name), report_images(storage_path)",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    ownReports = ((ownReportRows ?? []) as unknown as JoinedOwnReport[]).map((row) => {
      const station = Array.isArray(row.stations) ? row.stations[0] : row.stations;
      const photoPaths = (row.report_images ?? []).map((image) => image.storage_path);
      return {
        id: row.id,
        stationSlug: station?.slug ?? null,
        stationName: station?.name ?? "Estación",
        createdAt: row.created_at,
        level: row.congestion_level,
        wait: row.wait_minutes,
        people: row.people_count,
        hidden: row.is_hidden,
        photos: photoPaths,
        confirmations: row.confirmations_count,
        contradictions: row.contradictions_count,
      } satisfies MyReportView;
    });

    const signedPhotos = await signReportImages(
      supabase,
      ownReports.flatMap((report) => report.photos),
    );
    ownReports = ownReports.map((report) => ({
      ...report,
      photos: report.photos
        .map((path) => signedPhotos[path])
        .filter((url): url is string => Boolean(url)),
    }));
  }

  const isAdmin = isPrimaryAdmin(user);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            Mi perfil
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                <ShieldCheck size={14} /> Administrador
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
        </div>
        {isAdmin && (
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"
          >
            <ShieldCheck size={16} /> Panel administrativo
          </Link>
        )}
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_280px]">
        <ProfileForm
          key={`${(profile?.username as string) ?? ""}-${(profile?.avatar_url as string) ?? ""}`}
          initial={{
            username: (profile?.username as string) ?? "",
            displayName: (profile?.display_name as string) ?? "",
            avatarUrl: (profile?.avatar_url as string) ?? "",
          }}
          notificationPrefs={(profile?.notification_prefs as Record<string, boolean>) ?? {}}
          role={user.role}
          reputation={(profile?.reputation as number) ?? 0}
          reportsCount={(profile?.reports_count as number) ?? 0}
        />

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
            <h2 className="font-semibold">Estaciones favoritas</h2>
            {favorites.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Aún no guardas estaciones favoritas.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {favorites.map((station) => (
                  <li key={station.slug}>
                    <Link href={`/estaciones/${station.slug}`} className="text-brand-600 hover:underline dark:text-brand-400">
                      {station.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-white/10 dark:bg-ink-800">
            <h2 className="font-semibold">Privacidad</h2>
            <p className="mt-2 text-slate-500 dark:text-slate-400">
              Tu ubicación nunca se almacena. Solo se usa en tu dispositivo para mostrar estaciones cercanas si das permiso.
            </p>
          </div>
        </aside>
      </div>

      <MyReports reports={ownReports} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/app/perfil/profile-form";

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

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Mi perfil</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{user.email}</p>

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
    </div>
  );
}

import type { Metadata } from "next";
import { updateStation } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import { requireAdmin } from "@/lib/auth";
import type { SearchParams } from "@/lib/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Estaciones" };
export const dynamic = "force-dynamic";

type StationRow = {
  id: string;
  name: string;
  slug: string;
  order_index: number;
  district: string;
  address: string;
  is_active: boolean;
};

export default async function AdminStationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  const { data: rawStations } = await supabase
    .from("stations")
    .select("id, name, slug, order_index, district, address, is_active")
    .order("order_index", { ascending: true });

  const stations = (rawStations ?? []) as StationRow[];

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <Section
        title={`Estaciones (${stations.length})`}
        description="Los cambios se aplican mediante una RPC auditada. Desactivar una estación no borra sus reportes históricos."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stations.map((station) => (
            <form
              key={station.id}
              action={updateStation}
              className="space-y-2 rounded-2xl border border-slate-100 p-3 text-xs dark:border-white/10"
            >
              <input type="hidden" name="id" value={station.id} />
              <input type="hidden" name="redirectTo" value="/admin/estaciones" />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-slate-400">#{station.order_index} · {station.slug}</span>
                <Badge tone={station.is_active ? "success" : "warning"}>{station.is_active ? "Activa" : "Inactiva"}</Badge>
              </div>
              <label className="block font-semibold">
                Nombre
                <input name="name" required minLength={3} maxLength={80} defaultValue={station.name} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="block">
                Distrito
                <input name="district" maxLength={80} defaultValue={station.district} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="block">
                Dirección
                <input name="address" maxLength={200} defaultValue={station.address} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="is_active" value="true" defaultChecked={station.is_active} className="accent-emerald-600" />
                Estación activa
              </label>
              <ConfirmSubmit
                message={`¿Guardar los cambios de ${station.name}? La acción quedará auditada.`}
                className="rounded-lg bg-brand-600 px-3 py-1.5 font-bold text-white hover:bg-brand-700"
              >
                Guardar cambios
              </ConfirmSubmit>
            </form>
          ))}
        </div>
      </Section>
    </div>
  );
}

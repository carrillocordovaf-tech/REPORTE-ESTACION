import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { updateSetting } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import { SETTING_LIMITS, type SettingKey } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import type { SearchParams } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Configuración" };
export const dynamic = "force-dynamic";

type SettingRow = {
  key: string;
  value: unknown;
  description: string;
  updated_at: string;
};

function numericValue(value: unknown): number {
  if (typeof value === "number") return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  const { data: rawSettings } = await supabase
    .from("app_settings")
    .select("key, value, description, updated_at")
    .order("key", { ascending: true });

  const settings = (rawSettings ?? []) as SettingRow[];

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <Section
        title="Límites operativos"
        description="Estos valores se aplican en la base de datos mediante triggers, no solo en la interfaz. Cada cambio exige confirmación y queda auditado."
        action={<span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Settings size={14} /> Configuración</span>}
      >
        {settings.length === 0 ? (
          <EmptyState>No hay configuración disponible. Ejecuta el bloque 8 de la migración.</EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {settings.map((setting) => {
              const key = setting.key as SettingKey;
              const limits = SETTING_LIMITS[key];
              const current = numericValue(setting.value);

              return (
                <form key={setting.key} action={updateSetting} className="space-y-2 rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10">
                  <input type="hidden" name="key" value={setting.key} />
                  <input type="hidden" name="redirectTo" value="/admin/configuracion" />
                  <p className="flex items-center justify-between gap-2 font-bold">
                    {limits?.label ?? setting.key}
                    <Badge tone="brand">{current}</Badge>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{setting.description}</p>
                  <label className="block text-xs font-medium">
                    Nuevo valor
                    <input
                      type="number"
                      name="value"
                      required
                      min={limits?.min ?? 1}
                      max={limits?.max ?? 1000}
                      defaultValue={current}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5"
                    />
                  </label>
                  <label className="block text-xs font-medium">
                    Motivo del cambio (opcional)
                    <input
                      name="reason"
                      maxLength={500}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5"
                    />
                  </label>
                  <p className="text-[11px] text-slate-400">Actualizado {formatDateTime(setting.updated_at)}</p>
                  <ConfirmSubmit
                    message={`¿Guardar el nuevo valor de ${limits?.label ?? setting.key}? La acción quedará auditada.`}
                    className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700"
                  >
                    Guardar
                  </ConfirmSubmit>
                </form>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Privacidad y protección" description="Resumen del estado de seguridad aplicado por el bloque 8.">
        <ul className="grid gap-3 text-sm sm:grid-cols-2">
          <li className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
            <strong>Administrador único.</strong> Solo la cuenta principal puede acceder al panel; el rol admin está protegido por triggers.
          </li>
          <li className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
            <strong>Conversaciones privadas.</strong> El panel no permite leerlas. Solo se modera el mensaje denunciado sin exponer el contenido.
          </li>
          <li className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
            <strong>Fotografías.</strong> El bucket de reportes es privado y se muestran con URLs firmadas temporales que respetan la moderación.
          </li>
          <li className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
            <strong>Auditoría.</strong> Suspensiones, retiros, denuncias, estaciones y configuración se registran en una tabla inmutable.
          </li>
        </ul>
      </Section>
    </div>
  );
}

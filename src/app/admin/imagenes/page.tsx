import type { Metadata } from "next";
import { ImageIcon } from "lucide-react";
import { setImageModeration } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import type { SearchParams } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { signReportImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Imágenes" };
export const dynamic = "force-dynamic";

type ImageRow = {
  id: string;
  storage_path: string;
  moderation_status: string;
  created_at: string;
  reports:
    | {
        created_at: string;
        is_hidden: boolean;
        stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
      }
    | Array<{
        created_at: string;
        is_hidden: boolean;
        stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
      }>
    | null;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminImagesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const status = first(params.status) || "all";
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  let imagesQuery = supabase
    .from("report_images")
    .select("id, storage_path, moderation_status, created_at, reports(created_at, is_hidden, stations(name, slug))")
    .order("created_at", { ascending: false })
    .limit(120);

  if (status === "visible" || status === "hidden") {
    imagesQuery = imagesQuery.eq("moderation_status", status);
  }

  const { data: rawImages } = await imagesQuery;
  const images = (rawImages ?? []) as unknown as ImageRow[];
  const signed = await signReportImages(
    supabase,
    images.map((image) => image.storage_path),
    600,
  );

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800">
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><ImageIcon size={16} /> Imágenes de reportes</span>
        <label className="text-xs font-medium">
          Estado
          <select name="status" defaultValue={status} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-white/10 dark:bg-white/5">
            <option value="all">Todas</option>
            <option value="visible">Visibles</option>
            <option value="hidden">Retiradas</option>
          </select>
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">Filtrar</button>
      </form>

      <Section
        title={`Imágenes (${images.length})`}
        description="El bucket de fotos es privado. Aquí se usan URLs firmadas temporales; el retiro exige motivo y queda auditado."
      >
        {images.length === 0 ? (
          <EmptyState>No hay imágenes con estos filtros.</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((image) => {
              const report = Array.isArray(image.reports) ? image.reports[0] : image.reports;
              const station = report ? (Array.isArray(report.stations) ? report.stations[0] : report.stations) : null;
              const url = signed[image.storage_path];
              const hidden = image.moderation_status === "hidden";

              return (
                <li key={image.id} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={`Imagen de reporte en ${station?.name ?? "estación"}`} className="h-44 w-full object-cover" />
                  ) : (
                    <div className="grid h-44 place-items-center bg-slate-100 text-xs text-slate-500 dark:bg-white/5">Sin vista previa</div>
                  )}
                  <div className="space-y-2 p-3 text-xs">
                    <p className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      {station?.name ?? "Estación"}
                      <Badge tone={hidden ? "danger" : "success"}>{hidden ? "Retirada" : "Visible"}</Badge>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Subida {formatDateTime(image.created_at)}
                      {report ? ` · reporte ${report.is_hidden ? "retirado" : "visible"} del ${formatDateTime(report.created_at)}` : ""}
                    </p>
                    <form action={setImageModeration} className="space-y-2">
                      <input type="hidden" name="imageId" value={image.id} />
                      <input type="hidden" name="hidden" value={hidden ? "false" : "true"} />
                      <input type="hidden" name="redirectTo" value="/admin/imagenes" />
                      {hidden ? (
                        <ConfirmSubmit
                          message="¿Restaurar esta imagen? Volverá a mostrarse si su reporte sigue visible."
                          className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Restaurar imagen
                        </ConfirmSubmit>
                      ) : (
                        <>
                          <input
                            name="reason"
                            required
                            minLength={5}
                            maxLength={500}
                            placeholder="Motivo del retiro (obligatorio)"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                          />
                          <ConfirmSubmit
                            message="¿Retirar esta imagen? Dejará de mostrarse públicamente y quedará auditado."
                            className="w-full rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                          >
                            Retirar imagen
                          </ConfirmSubmit>
                        </>
                      )}
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

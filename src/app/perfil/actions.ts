"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { canDeleteReport } from "@/lib/reports";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

export type DeleteReportResult = { ok: true } | { ok: false; error: string };

type OwnedReport = {
  id: string;
  user_id: string;
  stations: { slug: string } | Array<{ slug: string }> | null;
  report_images: Array<{ storage_path: string }> | null;
};

/**
 * Elimina un reporte propio y sus fotografías.
 * La comprobación de propiedad se hace en el servidor y, además, RLS
 * impide que cualquier usuario elimine reportes de otra persona.
 */
export async function deleteOwnReport(reportId: string): Promise<DeleteReportResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para eliminar tus reportes." };

  const parsed = idSchema.safeParse(reportId);
  if (!parsed.success) return { ok: false, error: "Reporte no válido." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: rawReport, error: readError } = await supabase
    .from("reports")
    .select("id, user_id, stations(slug), report_images(storage_path)")
    .eq("id", parsed.data)
    .maybeSingle();

  if (readError) return { ok: false, error: "No se pudo consultar el reporte." };

  const report = rawReport as unknown as OwnedReport | null;
  if (!report) return { ok: false, error: "El reporte no existe o ya fue eliminado." };

  if (!canDeleteReport(report.user_id, user.id)) {
    return { ok: false, error: "No puedes eliminar reportes de otros usuarios." };
  }

  // Solo se intentan borrar rutas de la carpeta del usuario autenticado.
  const paths = (report.report_images ?? [])
    .map((image) => image.storage_path)
    .filter((path): path is string => typeof path === "string" && path.startsWith(`${user.id}/`));

  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from("report-images").remove(paths);
    if (storageError) {
      return { ok: false, error: "No se pudieron eliminar las fotografías. Intenta nuevamente." };
    }
  }

  // El filtro por user_id es una segunda barrera además de la política RLS.
  const { data: deleted, error: deleteError } = await supabase
    .from("reports")
    .delete()
    .eq("id", parsed.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (deleteError) return { ok: false, error: "No se pudo eliminar el reporte." };
  if (!deleted) return { ok: false, error: "No se pudo eliminar el reporte." };

  const station = Array.isArray(report.stations) ? report.stations[0] : report.stations;

  revalidatePath("/perfil");
  revalidatePath("/");
  revalidatePath("/estaciones");
  if (station?.slug) revalidatePath(`/estaciones/${station.slug}`);

  return { ok: true };
}

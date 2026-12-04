"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { reportSchema } from "@/lib/validation";

export type SubmitReportResult =
  | { ok: true; reportId: string }
  | { ok: false; error: string };

export async function submitReport(input: unknown): Promise<SubmitReportResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para publicar un reporte." };
  if (user.isSuspended) return { ok: false, error: "Tu cuenta está suspendida." };

  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos del reporte." };
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data, error } = await supabase
    .from("reports")
    .insert({ ...parsed.data, user_id: user.id })
    .select("id")
    .single();

  if (error || !data) {
    const message = error?.message ?? "No se pudo guardar el reporte.";
    return {
      ok: false,
      error: message.includes("Demasiadas")
        ? "Publicas muy seguido. Espera unos minutos antes de volver a intentar."
        : message,
    };
  }

  const { data: station } = await supabase
    .from("stations")
    .select("slug")
    .eq("id", parsed.data.station_id)
    .maybeSingle();

  revalidatePath("/");
  revalidatePath("/estaciones");
  if (station?.slug) revalidatePath(`/estaciones/${station.slug}`);

  return { ok: true, reportId: data.id as string };
}

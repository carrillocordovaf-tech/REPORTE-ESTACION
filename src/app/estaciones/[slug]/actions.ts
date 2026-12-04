"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type VoteResult = { ok: true; active: boolean } | { ok: false; error: string };

/** Confirma (1) o contradice (-1) un reporte. Volver a pulsar retira el voto. */
export async function voteReport(reportId: string, vote: 1 | -1, slug: string): Promise<VoteResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para confirmar reportes." };
  if (user.isSuspended) return { ok: false, error: "Tu cuenta está suspendida." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: existing } = await supabase
    .from("report_confirmations")
    .select("vote")
    .eq("report_id", reportId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing?.vote === vote) {
    const { error } = await supabase
      .from("report_confirmations")
      .delete()
      .eq("report_id", reportId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: "No se pudo retirar tu voto." };
  } else {
    const { error } = await supabase.from("report_confirmations").upsert(
      { report_id: reportId, user_id: user.id, vote },
      { onConflict: "report_id,user_id" },
    );
    if (error) return { ok: false, error: "No se pudo registrar tu voto." };
  }

  revalidatePath(`/estaciones/${slug}`);
  return { ok: true, active: existing?.vote !== vote };
}

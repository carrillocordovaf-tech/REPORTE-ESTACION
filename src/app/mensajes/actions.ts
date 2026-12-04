"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

export type StartConversationResult = { ok: true; id: string } | { ok: false; error: string };

export async function startConversation(username: string): Promise<StartConversationResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para escribir a otro pasajero." };
  if (user.isSuspended) return { ok: false, error: "Tu cuenta está suspendida." };

  const clean = username.trim().replace(/^@/, "");
  if (clean.length < 3) return { ok: false, error: "Escribe un nombre de usuario válido." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: target } = await supabase
    .from("profiles")
    .select("id, username")
    .eq("username", clean)
    .maybeSingle();

  if (!target) return { ok: false, error: "No se encontró ese nombre de usuario." };
  if (target.id === user.id) return { ok: false, error: "No puedes escribirte a ti mismo." };

  const [blockedByMe, blockedMe] = await Promise.all([
    supabase.from("user_blocks").select("blocker_id").eq("blocker_id", user.id).eq("blocked_id", target.id).maybeSingle(),
    supabase.from("user_blocks").select("blocker_id").eq("blocker_id", target.id).eq("blocked_id", user.id).maybeSingle(),
  ]);
  if (blockedByMe.data || blockedMe.data) {
    return { ok: false, error: "No puedes iniciar una conversación con este usuario." };
  }

  // Reutiliza una conversación existente para no duplicar invitaciones.
  const { data: myMemberships } = await supabase
    .from("conversation_members")
    .select("conversation_id")
    .eq("user_id", user.id);
  const myConversationIds = (myMemberships ?? []).map((row) => row.conversation_id as string);

  if (myConversationIds.length > 0) {
    const { data: existing } = await supabase
      .from("conversation_members")
      .select("conversation_id")
      .eq("user_id", target.id)
      .in("conversation_id", myConversationIds)
      .in("status", ["pending", "accepted"])
      .limit(1)
      .maybeSingle();

    if (existing?.conversation_id) {
      return { ok: true, id: existing.conversation_id as string };
    }
  }

  const { data: conversation, error } = await supabase
    .from("conversations")
    .insert({ created_by: user.id })
    .select("id")
    .single();
  if (error || !conversation) return { ok: false, error: "No se pudo crear la conversación." };

  const { error: membersError } = await supabase.from("conversation_members").insert([
    { conversation_id: conversation.id, user_id: user.id, status: "accepted", is_admin: true },
    { conversation_id: conversation.id, user_id: target.id, status: "pending", is_admin: false },
  ]);
  if (membersError) return { ok: false, error: "No se pudo invitar al otro usuario." };

  revalidatePath("/mensajes");
  return { ok: true, id: conversation.id as string };
}

export async function respondConversation(
  conversationId: string,
  accept: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para responder." };

  const parsedId = idSchema.safeParse(conversationId);
  if (!parsedId.success) return { ok: false, error: "Conversación no válida." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data, error } = await supabase
    .from("conversation_members")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("conversation_id", parsedId.data)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .select("conversation_id");

  if (error || !data?.length) {
    return { ok: false, error: "La solicitud ya no está pendiente." };
  }
  revalidatePath("/mensajes");
  revalidatePath(`/mensajes/${parsedId.data}`);
  return { ok: true };
}

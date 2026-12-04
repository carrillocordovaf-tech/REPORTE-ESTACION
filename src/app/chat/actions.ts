"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { isValidMessageImagePath } from "@/lib/chat";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { idSchema, messageSchema, reportReasonSchema } from "@/lib/validation";

export type SendMessageResult = { ok: true; id: string } | { ok: false; error: string };

export async function sendChatMessage(input: {
  scopeType: "general" | "station" | "conversation";
  stationChatId?: string | null;
  conversationId?: string | null;
  body: string;
  parentId?: string | null;
  imagePath?: string | null;
  path?: string;
}): Promise<SendMessageResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para enviar mensajes." };
  if (user.isSuspended) return { ok: false, error: "Tu cuenta está suspendida." };

  if (!["general", "station", "conversation"].includes(input.scopeType)) {
    return { ok: false, error: "Ámbito de mensaje no válido." };
  }

  let stationChatId: string | null = null;
  let conversationId: string | null = null;

  if (input.scopeType === "station") {
    const parsedChat = idSchema.safeParse(input.stationChatId);
    if (!parsedChat.success) return { ok: false, error: "Chat de estación no válido." };
    stationChatId = parsedChat.data;
  }

  if (input.scopeType === "conversation") {
    const parsedConversation = idSchema.safeParse(input.conversationId);
    if (!parsedConversation.success) return { ok: false, error: "Conversación no válida." };
    conversationId = parsedConversation.data;
  }

  const body = typeof input.body === "string" ? input.body.trim() : "";
  const imagePath =
    typeof input.imagePath === "string" && input.imagePath.trim()
      ? input.imagePath.trim()
      : null;
  const parentId = typeof input.parentId === "string" ? input.parentId : null;

  if (
    imagePath &&
    !isValidMessageImagePath(
      imagePath,
      {
        type: input.scopeType,
        id: stationChatId ?? conversationId,
      },
      user.id,
    )
  ) {
    return { ok: false, error: "La imagen no corresponde a esta conversación." };
  }

  const parsed = messageSchema.safeParse({
    body: body || (imagePath ? "📷 Foto compartida" : ""),
    parent_id: parentId,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa el mensaje." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  if (input.scopeType === "conversation") {
    const { data: allowed } = await supabase.rpc("can_access_conversation", {
      p_conversation_id: conversationId!,
    });
    if (!allowed) return { ok: false, error: "No tienes acceso a esta conversación." };
  }

  const payload = {
    user_id: user.id,
    conversation_id: conversationId,
    station_chat_id: stationChatId,
    parent_id: parsed.data.parent_id ?? null,
    body: body || null,
    image_path: imagePath,
  };

  const { data, error } = await supabase.from("messages").insert(payload).select("id").single();
  if (error || !data) {
    return { ok: false, error: error?.message ?? "No se pudo enviar el mensaje." };
  }

  if (input.path?.startsWith("/")) revalidatePath(input.path);
  return { ok: true, id: data.id as string };
}

export async function blockUser(blockedId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para bloquear usuarios." };

  const parsedId = idSchema.safeParse(blockedId);
  if (!parsedId.success) return { ok: false, error: "Usuario no válido." };
  if (parsedId.data === user.id) return { ok: false, error: "No puedes bloquearte a ti mismo." };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase
    .from("user_blocks")
    .insert({ blocker_id: user.id, blocked_id: parsedId.data });
  if (error && !error.message.includes("duplicate")) return { ok: false, error: error.message };
  return { ok: true };
}

export async function reportMessage(
  messageId: string,
  reason: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Inicia sesión para denunciar." };

  const parsedId = idSchema.safeParse(messageId);
  if (!parsedId.success) return { ok: false, error: "Mensaje no válido." };

  const parsedReason = reportReasonSchema.safeParse(reason);
  if (!parsedReason.success) {
    return {
      ok: false,
      error: parsedReason.error.issues[0]?.message ?? "Explica el motivo de la denuncia.",
    };
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase.from("content_reports").insert({
    reporter_id: user.id,
    message_id: parsedId.data,
    reason: parsedReason.data,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { SetupNotice } from "@/components/setup-notice";
import { StartConversationForm } from "@/app/mensajes/start-conversation-form";
import { getSessionUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mensajes privados" };
export const dynamic = "force-dynamic";

type MemberRow = {
  conversation_id: string;
  user_id: string;
  status: string;
  profiles: { username: string; display_name: string | null } | Array<{ username: string; display_name: string | null }> | null;
};

export default async function MensajesPage() {
  const user = await getSessionUser();
  const supabase = await getSupabaseServerClient();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <MessageCircle className="mx-auto text-brand-600 dark:text-brand-400" size={36} />
        <h1 className="mt-3 text-xl font-bold">Mensajes privados</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Inicia sesión para ver y escribir mensajes privados.</p>
        <Link href="/login?next=%2Fmensajes" className="mt-5 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white">
          Ingresar
        </Link>
      </div>
    );
  }

  const conversations: Array<{
    id: string;
    other: string;
    status: string;
    lastMessageAt: string;
  }> = [];

  if (supabase && !user.isSuspended) {
    const { data: myMemberships } = await supabase
      .from("conversation_members")
      .select("conversation_id, status")
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false });

    const ids = (myMemberships ?? []).map((row) => row.conversation_id as string);

    if (ids.length > 0) {
      const [{ data: memberRows }, { data: conversationRows }] = await Promise.all([
        supabase
          .from("conversation_members")
          .select("conversation_id, user_id, status, profiles(username, display_name)")
          .in("conversation_id", ids),
        supabase.from("conversations").select("id, last_message_at").in("id", ids),
      ]);

      const allMembers = (memberRows ?? []) as unknown as MemberRow[];
      const byConversation = new Map<string, string>();

      for (const row of allMembers) {
        if (row.user_id === user.id) continue;
        const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        byConversation.set(
          row.conversation_id,
          profile?.display_name || profile?.username || `Usuario ${row.status}`,
        );
      }

      for (const row of myMemberships ?? []) {
        const conv = (conversationRows ?? []).find((item) => item.id === row.conversation_id);
        conversations.push({
          id: row.conversation_id as string,
          other: byConversation.get(row.conversation_id as string) ?? "Conversación",
          status: row.status as string,
          lastMessageAt: (conv?.last_message_at as string) ?? "",
        });
      }
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Mensajes privados</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Chatea con otros pasajeros previa aceptación. Puedes bloquear o denunciar a usuarios dentro de la conversación.
      </p>

      {!isSupabaseConfigured() && <div className="mt-5"><SetupNotice /></div>}

      <div className="mt-6">
        {user.isSuspended ? (
          <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            Tu cuenta está suspendida y no puedes usar la mensajería.
          </p>
        ) : (
          <StartConversationForm />
        )}
      </div>

      <h2 className="mt-8 text-lg font-bold">Tus conversaciones</h2>
      {conversations.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10">
          Aún no tienes conversaciones.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <Link
                href={`/mensajes/${conversation.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-400 dark:border-white/10 dark:bg-ink-800"
              >
                <span>
                  <span className="block font-semibold">{conversation.other}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {conversation.status === "pending" ? "Solicitud pendiente" : formatDateTime(conversation.lastMessageAt)}
                  </span>
                </span>
                <MessageCircle className="text-slate-400" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

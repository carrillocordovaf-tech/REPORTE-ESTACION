import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatRoom } from "@/components/chat-room";
import { ResponseButtons } from "@/app/mensajes/[id]/response-buttons";
import { getSessionUser } from "@/lib/auth";
import { getChatMessages } from "@/lib/chat";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Conversación privada" };
export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const supabase = await getSupabaseServerClient();

  if (!user || !supabase) notFound();

  const { data: membership } = await supabase
    .from("conversation_members")
    .select("status")
    .eq("conversation_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) notFound();

  const { data: otherMembers } = await supabase
    .from("conversation_members")
    .select("user_id, profiles(username, display_name)")
    .eq("conversation_id", id)
    .neq("user_id", user.id);

  const others = (otherMembers ?? []) as unknown as Array<{
    user_id: string;
    profiles:
      | { username: string; display_name: string | null }
      | Array<{ username: string; display_name: string | null }>
      | null;
  }>;
  const firstOther = others[0];
  const profile = firstOther?.profiles;
  const otherLabel =
    (Array.isArray(profile) ? profile[0]?.display_name || profile[0]?.username : profile?.display_name || profile?.username) ||
    "Pasajero";

  const status = membership.status as string;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <nav className="mb-4 text-xs text-slate-500 dark:text-slate-400">
        <Link href="/mensajes" className="hover:underline">Mensajes</Link>
        <span className="mx-2">/</span>
        <span>{otherLabel}</span>
      </nav>
      <h1 className="text-2xl font-bold">Conversación con {otherLabel}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Los mensajes privados solo son visibles para quienes aceptaron la conversación.
      </p>

      <div className="mt-5">
        {status === "pending" ? (
          <ResponseButtons conversationId={id} />
        ) : status === "declined" ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-ink-800">
            Esta solicitud fue rechazada.
          </p>
        ) : user.isSuspended ? (
          <p className="rounded-2xl bg-red-50 p-6 text-center text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            Tu cuenta está suspendida. Puedes leer, pero no enviar mensajes.
          </p>
        ) : (
          <ChatRoom
            scope={{ type: "conversation", id, title: otherLabel }}
            messages={await getChatMessages(supabase, { type: "conversation", id, title: otherLabel }, user.id)}
            canSend
            currentUserId={user.id}
            path={`/mensajes/${id}`}
          />
        )}
      </div>
    </div>
  );
}

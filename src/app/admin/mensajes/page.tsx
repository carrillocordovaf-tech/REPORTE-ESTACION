import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";
import { deletePublicMessage } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, EmptyState, Section } from "@/app/admin/_components/ui";
import { requireAdmin } from "@/lib/auth";
import type { SearchParams } from "@/lib/admin";
import { formatDateTime, stripHtml } from "@/lib/format";
import { signStorageImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Chat público" };
export const dynamic = "force-dynamic";

type MessageRow = {
  id: string;
  user_id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
  station_chat_id: string | null;
  profiles:
    | { username: string; display_name: string | null }
    | Array<{ username: string; display_name: string | null }>
    | null;
};

type StationChatRow = {
  id: string;
  stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
};

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  const { data: rawMessages } = await supabase
    .from("messages")
    .select("id, user_id, body, image_path, created_at, station_chat_id, profiles(username, display_name)")
    .is("conversation_id", null)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(100);

  const messages = (rawMessages ?? []) as unknown as MessageRow[];
  const chatIds = [...new Set(messages.map((message) => message.station_chat_id).filter((id): id is string => Boolean(id)))];

  const { data: rawChats } = chatIds.length
    ? await supabase.from("station_chats").select("id, stations(name, slug)").in("id", chatIds)
    : { data: [] };

  const chats = new Map(
    ((rawChats ?? []) as unknown as StationChatRow[]).map((chat) => [chat.id, chat]),
  );
  const signedImages = await signStorageImages(
    supabase,
    "message-images",
    messages.map((message) => message.image_path).filter((path): path is string => Boolean(path)),
    600,
  );

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <Section
        title={`Chat público (${messages.length} mensajes recientes)`}
        description="Solo se muestran mensajes del chat general y de estaciones. Las conversaciones privadas no aparecen aquí."
        action={<span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><MessageSquare size={14} /> Últimos 100</span>}
      >
        {messages.length === 0 ? (
          <EmptyState>No hay mensajes públicos recientes.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {messages.map((message) => {
              const profile = Array.isArray(message.profiles) ? message.profiles[0] : message.profiles;
              const chat = message.station_chat_id ? chats.get(message.station_chat_id) : null;
              const station = chat ? (Array.isArray(chat.stations) ? chat.stations[0] : chat.stations) : null;
              const imageUrl = message.image_path ? signedImages[message.image_path] : null;

              return (
                <li key={message.id} className="rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {profile?.display_name || profile?.username || "Pasajero"} · {station?.name ?? "Chat general L1"} · {formatDateTime(message.created_at)}
                      </p>
                      {message.body && <p className="mt-2 whitespace-pre-wrap break-words">{stripHtml(message.body)}</p>}
                      {imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageUrl} alt="Imagen del mensaje público" className="mt-2 h-24 w-36 rounded-lg object-cover" />
                      )}
                    </div>
                    <form action={deletePublicMessage} className="w-full space-y-2 sm:w-64">
                      <input type="hidden" name="messageId" value={message.id} />
                      <input type="hidden" name="redirectTo" value="/admin/mensajes" />
                      <input
                        name="reason"
                        required
                        minLength={5}
                        maxLength={500}
                        placeholder="Motivo del retiro (obligatorio)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                      />
                      <ConfirmSubmit
                        message="¿Retirar este mensaje público? Quedará marcado como eliminado y la acción será auditada."
                        className="w-full rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                      >
                        Retirar mensaje público
                      </ConfirmSubmit>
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

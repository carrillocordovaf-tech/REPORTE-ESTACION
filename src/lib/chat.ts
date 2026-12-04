import type { SupabaseClient } from "@supabase/supabase-js";
import { stripHtml } from "@/lib/format";

export type ChatScope =
  | { type: "general" }
  | { type: "station"; chatId: string; slug: string; name: string }
  | { type: "conversation"; id: string; title: string };

export type ChatMessageView = {
  id: string;
  userId: string;
  userLabel: string;
  body: string;
  imageUrl: string | null;
  imagePath: string | null;
  createdAt: string;
  parentId: string | null;
  mine: boolean;
};

type JoinedMessage = {
  id: string;
  user_id: string;
  parent_id: string | null;
  body: string | null;
  image_path: string | null;
  created_at: string;
  profiles: { username: string; display_name: string | null } | Array<{ username: string; display_name: string | null }> | null;
};

export async function getChatMessages(
  supabase: SupabaseClient,
  scope: ChatScope,
  currentUserId: string | undefined,
  limit = 40,
): Promise<ChatMessageView[]> {
  let query = supabase
    .from("messages")
    .select("id, user_id, parent_id, body, image_path, created_at, profiles(username, display_name)")
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (scope.type === "station") query = query.eq("station_chat_id", scope.chatId);
  else if (scope.type === "conversation") query = query.eq("conversation_id", scope.id);
  else {
    query = query.is("conversation_id", null).is("station_chat_id", null);
  }

  const { data } = await query;
  const rows = (data ?? []) as unknown as JoinedMessage[];

  const messages = await Promise.all(
    rows.map(async (row) => {
      const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      let imageUrl: string | null = null;
      if (row.image_path) {
        const { data: signed } = await supabase.storage
          .from("message-images")
          .createSignedUrl(row.image_path, 60 * 60);
        imageUrl = signed?.signedUrl ?? null;
      }

      return {
        id: row.id,
        userId: row.user_id,
        userLabel: profile?.display_name || profile?.username || "Pasajero",
        body: row.body ? stripHtml(row.body) : "",
        imageUrl,
        imagePath: row.image_path,
        createdAt: row.created_at,
        parentId: row.parent_id,
        mine: row.user_id === currentUserId,
      } satisfies ChatMessageView;
    }),
  );

  return messages.reverse();
}

export function messageStoragePath(scope: ChatScope, userId: string): string {
  const timestamp = Date.now();
  if (scope.type === "station") return `${userId}/stations/${scope.chatId}/${timestamp}.webp`;
  if (scope.type === "conversation") return `${userId}/conversations/${scope.id}/${timestamp}.webp`;
  return `${userId}/general/${timestamp}.webp`;
}

/**
 * Comprueba que una imagen adjunta pertenezca al usuario y al ámbito del
 * mensaje. Evita que un cliente malicioso reutilice imágenes de otra sala.
 */
export function isValidMessageImagePath(
  imagePath: string,
  scope: { type: "general" | "station" | "conversation"; id?: string | null },
  userId: string,
): boolean {
  if (!imagePath || imagePath.includes("..")) return false;

  let prefix: string;
  if (scope.type === "general") {
    prefix = `${userId}/general/`;
  } else if (!scope.id) {
    return false;
  } else if (scope.type === "station") {
    prefix = `${userId}/stations/${scope.id}/`;
  } else {
    prefix = `${userId}/conversations/${scope.id}/`;
  }

  if (!imagePath.startsWith(prefix)) return false;
  const filename = imagePath.slice(prefix.length);
  return filename.length > 0 && !filename.includes("/");
}

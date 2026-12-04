"use client";

import { Image as ImageIcon, LoaderCircle, Reply, Send, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { sendChatMessage } from "@/app/chat/actions";
import { ModerationButtons } from "@/components/moderation-buttons";
import { messageStoragePath, type ChatMessageView, type ChatScope } from "@/lib/chat";
import { compressImage, validateImageFile } from "@/lib/image";
import { formatDateTime } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function ChatRoom({
  scope,
  messages,
  canSend,
  currentUserId,
  path,
}: {
  scope: ChatScope;
  messages: ChatMessageView[];
  canSend: boolean;
  currentUserId: string | null;
  path: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessageView | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stationChatId = scope.type === "station" ? scope.chatId : null;
  const conversationId = scope.type === "conversation" ? scope.id : null;
  const channelKey =
    scope.type === "station"
      ? `station-${stationChatId}`
      : scope.type === "conversation"
        ? `conversation-${conversationId}`
        : "general";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const config: { event: "INSERT"; schema: "public"; table: "messages"; filter?: string } = {
      event: "INSERT",
      schema: "public",
      table: "messages",
    };
    if (stationChatId) config.filter = `station_chat_id=eq.${stationChatId}`;
    if (conversationId) config.filter = `conversation_id=eq.${conversationId}`;

    const channel = supabase
      .channel(`chat-${channelKey}`)
      .on("postgres_changes", config, () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => router.refresh(), 500);
      })
      .subscribe();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [channelKey, stationChatId, conversationId, router]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!body.trim() && !file) return;

    if (file) {
      const invalid = validateImageFile(file);
      if (invalid) {
        setError(invalid);
        return;
      }
    }
    if (!currentUserId) {
      setError("Inicia sesión nuevamente para enviar mensajes.");
      return;
    }

    startTransition(async () => {
      const supabase = getSupabaseBrowserClient();
      let imagePath: string | null = null;

      if (file && supabase) {
        try {
          const blob = await compressImage(file, 1280, 0.75);
          imagePath = messageStoragePath(scope, currentUserId);
          const { error: uploadError } = await supabase.storage
            .from("message-images")
            .upload(imagePath, blob, { contentType: "image/webp", upsert: true });
          if (uploadError) throw uploadError;
        } catch {
          setError("No se pudo subir la imagen. Intenta con otra foto.");
          return;
        }
      }

      const result = await sendChatMessage({
        scopeType: scope.type,
        stationChatId: scope.type === "station" ? scope.chatId : null,
        conversationId: scope.type === "conversation" ? scope.id : null,
        body: body.trim() || "📷 Foto compartida",
        parentId: replyTo?.id ?? null,
        imagePath,
        path,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBody("");
      setFile(null);
      setReplyTo(null);
      router.refresh();
    });
  }

  return (
    <div className="flex h-[70dvh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-ink-800">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="mt-16 text-center text-sm text-slate-500 dark:text-slate-400">
            Aún no hay mensajes. Inicia la conversación con respeto.
          </p>
        ) : (
          messages.map((message) => {
            const parent = message.parentId
              ? messages.find((item) => item.id === message.parentId)
              : null;
            return (
              <article
                key={message.id}
                className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm sm:max-w-[70%]", message.mine ? "ml-auto bg-brand-600 text-white" : "bg-slate-100 dark:bg-white/10")}
              >
                {parent && (
                  <p className={cn("mb-1 rounded bg-black/5 px-2 py-1 text-[11px] dark:bg-white/10", message.mine ? "text-emerald-50" : "text-slate-500 dark:text-slate-300")}>
                    ↳ {parent.body.slice(0, 80) || "Foto"}
                  </p>
                )}
                <div className={cn("mb-1 flex items-center gap-2 text-[11px]", message.mine ? "text-emerald-50" : "text-slate-500 dark:text-slate-400")}>
                  <span className="font-semibold">{message.userLabel}</span>
                  <span>{formatDateTime(message.createdAt)}</span>
                </div>
                {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                {message.imageUrl && (
                  <Image
                    src={message.imageUrl}
                    alt="Foto compartida en el chat"
                    width={400}
                    height={300}
                    className="mt-2 max-h-64 w-full rounded-lg object-cover"
                  />
                )}
                <div className={cn("mt-1 flex items-center gap-1", message.mine ? "text-emerald-50" : "text-slate-400")}>
                  <button
                    type="button"
                    onClick={() => setReplyTo(message)}
                    className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10"
                    title="Responder"
                  >
                    <Reply size={13} />
                  </button>
                  {!message.mine && (
                    <ModerationButtons messageId={message.id} userId={message.userId} userLabel={message.userLabel} />
                  )}
                </div>
              </article>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {canSend ? (
        <form onSubmit={submit} className="border-t border-slate-200 p-3 dark:border-white/10">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-white/5">
              <span className="truncate">Respondiendo a: {replyTo.body.slice(0, 60) || "Foto"}</span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancelar respuesta">
                <X size={14} />
              </button>
            </div>
          )}
          {file && (
            <p className="mb-2 flex items-center gap-1 text-xs text-slate-500">
              <ImageIcon size={14} /> {file.name}
            </p>
          )}
          {error && <p role="alert" className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex items-end gap-2">
            <label className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" title="Adjuntar foto">
              <ImageIcon size={19} />
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </label>
            <textarea
              value={body}
              rows={1}
              maxLength={2000}
              placeholder="Escribe un mensaje…"
              onChange={(event) => setBody(event.target.value)}
              className="max-h-28 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-white/10 dark:bg-white/5"
            />
            <button
              type="submit"
              disabled={pending || (!body.trim() && !file)}
              className="rounded-xl bg-brand-600 p-2.5 text-white hover:bg-brand-700 disabled:opacity-50"
              aria-label="Enviar mensaje"
            >
              {pending ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}
            </button>
          </div>
        </form>
      ) : (
        <div className="border-t border-slate-200 p-4 text-center text-sm dark:border-white/10">
          <Link href="/login?next=%2Fchat" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Inicia sesión para participar en el chat
          </Link>
        </div>
      )}
    </div>
  );
}

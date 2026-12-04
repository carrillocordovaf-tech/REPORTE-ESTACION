import type { Metadata } from "next";
import Link from "next/link";
import { ChatRoom } from "@/components/chat-room";
import { SetupNotice } from "@/components/setup-notice";
import { getSessionUser } from "@/lib/auth";
import { getChatMessages, type ChatScope } from "@/lib/chat";
import { getStations } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Chat de la Línea 1" };
export const dynamic = "force-dynamic";

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ station?: string }>;
}) {
  const { station: stationSlug } = await searchParams;
  const [user, supabase, stations] = await Promise.all([
    getSessionUser(),
    getSupabaseServerClient(),
    getStations(),
  ]);

  const station = stationSlug ? stations.find((item) => item.slug === stationSlug) : undefined;
  let chatId: string | null = null;

  if (station && supabase) {
    const { data } = await supabase
      .from("station_chats")
      .select("id")
      .eq("station_id", station.id)
      .maybeSingle();
    chatId = (data?.id as string) ?? null;
  }

  const scope: ChatScope = station && chatId
    ? { type: "station", chatId, slug: station.slug, name: station.name }
    : { type: "general" };

  const messages = supabase
    ? await getChatMessages(supabase, scope, user?.id)
    : [];

  const path = stationSlug ? `/chat?station=${encodeURIComponent(stationSlug)}` : "/chat";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {scope.type === "station" ? `Chat de ${scope.name}` : "Chat general de la Línea 1"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Conversación en tiempo real entre pasajeros. Respeta a los demás usuarios.
          </p>
        </div>
        <Link href="/mensajes" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          Mensajes privados
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <Link
          href="/chat"
          className={cnBadge(scope.type === "general")}
        >
          General L1
        </Link>
        {stations.slice(0, 8).map((item) => (
          <Link
            key={item.id}
            href={`/chat?station=${item.slug}`}
            className={cnBadge(scope.type === "station" && scope.slug === item.slug)}
          >
            {item.name}
          </Link>
        ))}
        <Link href="/estaciones" className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300">
          Más estaciones →
        </Link>
      </div>

      {!isSupabaseConfigured() && <div className="mt-4"><SetupNotice /></div>}

      {stationSlug && !chatId && isSupabaseConfigured() && (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          El chat de esta estación requiere aplicar las migraciones y la semilla de Supabase. Mientras tanto, puedes usar el chat general.
        </p>
      )}

      <div className="mt-5">
        <ChatRoom
          scope={scope}
          messages={messages}
          canSend={Boolean(user && !user.isSuspended)}
          currentUserId={user?.id ?? null}
          path={path}
        />
      </div>
    </div>
  );
}

function cnBadge(active: boolean) {
  return `rounded-full px-3 py-1.5 font-semibold transition ${
    active
      ? "bg-brand-600 text-white"
      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300"
  }`;
}

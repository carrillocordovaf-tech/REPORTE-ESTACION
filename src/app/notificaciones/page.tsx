import type { Metadata } from "next";
import Link from "next/link";
import { Bell, BellOff } from "lucide-react";
import { NotificationActions } from "@/app/notificaciones/notification-actions";
import { getSessionUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notificaciones" };
export const dynamic = "force-dynamic";

export default async function NotificacionesPage() {
  const user = await getSessionUser();
  const supabase = await getSupabaseServerClient();

  let notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    is_read: boolean;
    created_at: string;
  }> = [];

  if (user && supabase) {
    const { data } = await supabase
      .from("notifications")
      .select("id, type, title, body, data, is_read, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    notifications = (data ?? []) as typeof notifications;
  }

  function hrefFor(item: (typeof notifications)[number]): string {
    const data = item.data ?? {};
    if (item.type === "private_message" || item.type === "conversation_request") {
      return data.conversation_id ? `/mensajes/${String(data.conversation_id)}` : "/mensajes";
    }
    if (data.station_id) {
      // El literal se resuelve en el cliente; aquí mostramos el listado completo.
      return "/estaciones";
    }
    return "/perfil";
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Notificaciones</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Avisos de congestión, incidencias y mensajes. Se evita el envío repetido de alertas.
          </p>
        </div>
        {notifications.some((item) => !item.is_read) && <NotificationActions />}
      </div>

      {!user ? (
        <p className="mt-6 rounded-xl bg-slate-100 p-6 text-center text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">
          <Link href="/login?next=%2Fnotificaciones" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Inicia sesión
          </Link>{" "}
          para ver tus notificaciones.
        </p>
      ) : notifications.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-white/10">
          <BellOff className="mx-auto text-slate-400" size={30} />
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No tienes notificaciones por ahora.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-2">
          {notifications.map((item) => (
            <li
              key={item.id}
              className={`flex items-start gap-3 rounded-xl border p-4 ${
                item.is_read
                  ? "border-slate-200 bg-white dark:border-white/10 dark:bg-ink-800"
                  : "border-brand-300 bg-brand-50 dark:border-brand-500/30 dark:bg-brand-500/10"
              }`}
            >
              <Bell size={17} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
              <div className="min-w-0 flex-1">
                <Link href={hrefFor(item)} className="block text-sm font-semibold hover:underline">
                  {item.title}
                </Link>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{item.body}</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{formatDateTime(item.created_at)}</p>
              </div>
              {!item.is_read && <NotificationActions id={item.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

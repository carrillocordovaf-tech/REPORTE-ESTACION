"use client";

import { CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markAllNotificationsRead, markNotificationRead } from "@/app/notificaciones/actions";

export function NotificationActions({ id }: { id?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function mark() {
    startTransition(async () => {
      const result = id ? await markNotificationRead(id) : await markAllNotificationsRead();
      if (!result.ok) setError("No se pudo actualizar.");
      else router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={mark}
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50 disabled:opacity-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
      >
        <CheckCheck size={14} /> {id ? "Marcar leída" : "Marcar todas"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </>
  );
}

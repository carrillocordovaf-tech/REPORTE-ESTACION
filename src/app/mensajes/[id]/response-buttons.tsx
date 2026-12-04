"use client";

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { respondConversation } from "@/app/mensajes/actions";

export function ResponseButtons({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function respond(accept: boolean) {
    setError("");
    startTransition(async () => {
      const result = await respondConversation(conversationId, accept);
      if (!result.ok) {
        setError(result.error ?? "No se pudo responder.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
      <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
        Tienes una solicitud para iniciar una conversación privada.
      </p>
      <div className="mt-3 flex justify-center gap-2">
        <button
          type="button"
          onClick={() => respond(true)}
          disabled={pending}
          className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          <Check size={16} /> Aceptar
        </button>
        <button
          type="button"
          onClick={() => respond(false)}
          disabled={pending}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50 dark:border-white/20"
        >
          <X size={16} /> Rechazar
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}

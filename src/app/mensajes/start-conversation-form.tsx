"use client";

import { LoaderCircle, MessageCirclePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startConversation } from "@/app/mensajes/actions";

export function StartConversationForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await startConversation(username);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/mensajes/${result.id}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
      <h2 className="font-bold">Nueva conversación</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        El otro pasajero debe aceptar antes de que puedan escribirse.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Nombre de usuario"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-white/10 dark:bg-white/5"
        />
        <button
          type="submit"
          disabled={pending || username.trim().length < 3}
          className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {pending ? <LoaderCircle size={16} className="animate-spin" /> : <MessageCirclePlus size={16} />}
          Iniciar
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </form>
  );
}

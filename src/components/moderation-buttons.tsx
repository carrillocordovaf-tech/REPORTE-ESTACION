"use client";

import { Ban, Flag } from "lucide-react";
import { useState, useTransition } from "react";
import { blockUser, reportMessage } from "@/app/chat/actions";

export function ModerationButtons({
  messageId,
  userId,
  userLabel,
}: {
  messageId: string;
  userId: string;
  userLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();

  function block() {
    setFeedback("");
    startTransition(async () => {
      const result = await blockUser(userId);
      setFeedback(result.ok ? `Usuario ${userLabel} bloqueado.` : result.error ?? "No se pudo bloquear.");
    });
  }

  function report() {
    setFeedback("");
    startTransition(async () => {
      const result = await reportMessage(messageId, reason);
      if (result.ok) {
        setFeedback("Denuncia enviada al equipo de moderación.");
        setOpen(false);
        setReason("");
      } else {
        setFeedback(result.error ?? "No se pudo enviar la denuncia.");
      }
    });
  }

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={block}
        disabled={pending}
        title={`Bloquear a ${userLabel}`}
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 disabled:opacity-50 dark:hover:bg-white/10"
      >
        <Ban size={13} />
        <span className="sr-only">Bloquear a {userLabel}</span>
      </button>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        title="Denunciar mensaje"
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-white/10"
      >
        <Flag size={13} />
        <span className="sr-only">Denunciar mensaje</span>
      </button>

      {open && (
        <div className="absolute right-0 top-6 z-20 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-white/10 dark:bg-ink-800">
          <label className="text-xs font-semibold">
            Motivo de la denuncia
            <textarea
              value={reason}
              minLength={5}
              maxLength={500}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs dark:border-white/10 dark:bg-white/5"
            />
          </label>
          <button
            type="button"
            onClick={report}
            disabled={pending || reason.trim().length < 5}
            className="mt-2 w-full rounded-lg bg-red-600 py-1.5 text-xs font-bold text-white disabled:opacity-50"
          >
            Enviar denuncia
          </button>
        </div>
      )}

      {feedback && <span className="text-[11px] text-slate-500 dark:text-slate-400">{feedback}</span>}
    </div>
  );
}

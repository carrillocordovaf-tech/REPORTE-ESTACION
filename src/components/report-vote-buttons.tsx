"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { voteReport } from "@/app/estaciones/[slug]/actions";
import { cn } from "@/lib/utils";

export function ReportVoteButtons({
  reportId,
  slug,
  confirmations,
  contradictions,
  initialVote,
  canVote,
}: {
  reportId: string;
  slug: string;
  confirmations: number;
  contradictions: number;
  initialVote: 1 | -1 | null;
  canVote: boolean;
}) {
  const [vote, setVote] = useState<1 | -1 | null>(initialVote);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function cast(next: 1 | -1) {
    setError("");
    startTransition(async () => {
      const result = await voteReport(reportId, next, slug);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setVote(result.active ? next : null);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => cast(1)}
        disabled={!canVote || pending}
        aria-pressed={vote === 1}
        className={cn(
          "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50",
          vote === 1
            ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
            : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5",
        )}
      >
        <ThumbsUp size={14} /> Confirmar <span className="tabular-nums">{confirmations}</span>
      </button>
      <button
        type="button"
        onClick={() => cast(-1)}
        disabled={!canVote || pending}
        aria-pressed={vote === -1}
        className={cn(
          "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50",
          vote === -1
            ? "border-red-400 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
            : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5",
        )}
      >
        <ThumbsDown size={14} /> Contradecir <span className="tabular-nums">{contradictions}</span>
      </button>
      {!canVote && (
        <LinkToLogin />
      )}
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </div>
  );
}

function LinkToLogin() {
  return (
    <Link href="/login?next=%2Festaciones" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
      Ingresa para opinar
    </Link>
  );
}

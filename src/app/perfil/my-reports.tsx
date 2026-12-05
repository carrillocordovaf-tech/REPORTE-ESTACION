"use client";

import { Clock3, LoaderCircle, MapPin, ShieldAlert, Trash2, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteOwnReport } from "@/app/perfil/actions";
import { CongestionBadge } from "@/components/congestion-badge";
import { WAIT_META } from "@/lib/constants";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { CongestionLevel, WaitBucket } from "@/lib/types";

export type MyReportView = {
  id: string;
  stationSlug: string | null;
  stationName: string;
  createdAt: string;
  level: Exclude<CongestionLevel, "gray">;
  wait: WaitBucket;
  people: number;
  hidden: boolean;
  photos: string[];
  confirmations: number;
  contradictions: number;
};

export function MyReports({ reports }: { reports: MyReportView[] }) {
  const router = useRouter();
  const [items, setItems] = useState(reports);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function requestDelete(id: string) {
    setError("");
    setConfirming(id);
  }

  function cancelDelete() {
    if (!pending) setConfirming(null);
  }

  function confirmDelete(id: string) {
    setError("");
    startTransition(async () => {
      const result = await deleteOwnReport(id);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setItems((current) => current.filter((item) => item.id !== id));
      setConfirming(null);
      router.refresh();
    });
  }

  return (
    <section className="mt-8" aria-labelledby="mis-reportes-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="mis-reportes-title" className="text-xl font-bold">
            Mis reportes
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Solo tú puedes eliminar los reportes que publicaste. Al eliminarlos también se borran sus fotografías.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
          {items.length} {items.length === 1 ? "reporte" : "reportes"}
        </span>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
          Aún no has publicado reportes. Cuando lo hagas, aparecerán aquí para que puedas gestionarlos.
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {items.map((report) => {
            const isConfirming = confirming === report.id;

            return (
              <li
                key={report.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-ink-800"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CongestionBadge level={report.level} />
                      {report.hidden && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                          <ShieldAlert size={12} /> Oculto por moderación
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 font-semibold">
                      <MapPin size={15} className="shrink-0 text-slate-400" />
                      {report.stationSlug ? (
                        <Link
                          href={`/estaciones/${report.stationSlug}`}
                          className="hover:text-brand-600 hover:underline dark:hover:text-brand-400"
                        >
                          {report.stationName}
                        </Link>
                      ) : (
                        report.stationName
                      )}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTime(report.createdAt)} · {timeAgo(report.createdAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => requestDelete(report.id)}
                    disabled={pending || isConfirming}
                    aria-expanded={isConfirming}
                    aria-controls={`confirm-delete-${report.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/10"
                  >
                    <Trash2 size={14} /> Eliminar
                  </button>
                </div>

                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Users size={14} className="text-slate-400" />
                    <dt className="sr-only">Personas</dt>
                    <dd>{report.people} personas aprox.</dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock3 size={14} className="text-slate-400" />
                    <dt className="sr-only">Espera</dt>
                    <dd>{WAIT_META[report.wait]}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Confirmaciones y contradicciones</dt>
                    <dd>
                      {report.confirmations} confirmaciones · {report.contradictions} contradicciones
                    </dd>
                  </div>
                </dl>

                {report.photos.length > 0 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {report.photos.map((photo) => (
                      <Image
                        key={photo}
                        src={photo}
                        alt={`Fotografía de tu reporte en ${report.stationName}`}
                        width={200}
                        height={150}
                        className="h-24 w-32 shrink-0 rounded-lg object-cover"
                      />
                    ))}
                  </div>
                )}

                {isConfirming && (
                  <div
                    id={`confirm-delete-${report.id}`}
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/30 dark:bg-red-500/10"
                  >
                    <p className="text-sm font-semibold text-red-800 dark:text-red-200">
                      ¿Eliminar este reporte?
                    </p>
                    <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                      Se borrarán también sus fotografías y dejará de contar para el estado de la estación. Esta acción
                      no se puede deshacer.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => confirmDelete(report.id)}
                        disabled={pending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {pending ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        Sí, eliminar
                      </button>
                      <button
                        type="button"
                        onClick={cancelDelete}
                        disabled={pending}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-white/20 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

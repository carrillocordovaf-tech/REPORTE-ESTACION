import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogIn, ShieldCheck } from "lucide-react";
import { ReportForm } from "@/app/reportar/report-form";
import { SetupNotice } from "@/components/setup-notice";
import { getSessionUser } from "@/lib/auth";
import { getStations } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Reportar estación",
  description: "Publica el estado del servicio en una estación de la Línea 1.",
};
export const dynamic = "force-dynamic";

export default async function ReportarPage() {
  const [stations, user] = await Promise.all([getStations(), getSessionUser()]);
  const options = stations.map(({ id, slug, name }) => ({ id, slug, name }));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Reportar una estación</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Tu observación se mostrará como estimación de pasajeros durante unos minutos y ayudará a quienes llegan después.
      </p>

      {!isSupabaseConfigured() && <div className="mt-6"><SetupNotice /></div>}

      <div className="mt-6">
        {!user ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-ink-800">
            <ShieldCheck className="mx-auto text-brand-600 dark:text-brand-400" size={36} />
            <h2 className="mt-3 text-lg font-bold">Inicia sesión para publicar</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Cualquier persona puede consultar el estado de las estaciones. Para publicar reportes necesitas una cuenta verificada.
            </p>
            <Link
              href="/login?next=%2Freportar"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
            >
              <LogIn size={17} /> Ingresar o registrarme
            </Link>
          </div>
        ) : user.isSuspended ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            Tu cuenta está suspendida. Puedes consultar la información pública, pero no publicar reportes.
          </div>
        ) : (
          <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Cargando formulario…</div>}>
            <ReportForm stations={options} />
          </Suspense>
        )}
      </div>
    </div>
  );
}

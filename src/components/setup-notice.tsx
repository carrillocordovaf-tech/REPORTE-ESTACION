import Link from "next/link";

/** Aviso honesto cuando aún no hay credenciales públicas configuradas. */
export function SetupNotice() {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <p className="font-semibold">Configuración pendiente de Supabase</p>
      <p className="mt-1">
        La interfaz está lista, pero todavía no hay conexión con la base de datos. Las estaciones se muestran
        <strong> sin información de congestión</strong> porque no existen reportes: no se inventan estados.
      </p>
      <p className="mt-2">
        Copia <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">.env.example</code> a
        <code className="mx-1 rounded bg-amber-100 px-1 dark:bg-amber-500/20">.env.local</code> y completa la URL y la clave anon.
        Guía: <Link className="underline" href="/documentacion">configuración paso a paso</Link>.
      </p>
    </div>
  );
}

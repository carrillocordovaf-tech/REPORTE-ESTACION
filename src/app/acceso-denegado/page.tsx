import Link from "next/link";

export default function AccesoDenegadoPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Acceso denegado</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Esta sección está reservada exclusivamente a la cuenta principal de administración. La
        autorización se verifica en el servidor y con RLS.
      </p>
      <Link href="/" className="mt-6 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white">
        Volver al inicio
      </Link>
    </div>
  );
}

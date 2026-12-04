import Link from "next/link";

export default function SuspendidoPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Cuenta suspendida</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Tu cuenta no puede publicar reportes ni mensajes. Puedes seguir consultando la información pública.
      </p>
      <Link href="/" className="mt-6 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white">
        Consultar estaciones
      </Link>
    </div>
  );
}

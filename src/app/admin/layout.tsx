import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AdminNav } from "@/app/admin/_components/admin-nav";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Panel administrativo", template: "%s · Administración" },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
            <ShieldCheck size={14} /> Cuenta principal
          </p>
          <h1 className="mt-2 text-2xl font-bold">Panel administrativo</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {admin.email} · acceso exclusivo del administrador. Cada acción sensible queda auditada.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/10"
        >
          Ver sitio público
        </Link>
      </header>

      <div className="mt-6 border-b border-slate-200 pb-2 dark:border-white/10">
        <AdminNav />
      </div>

      <main className="mt-6">{children}</main>

      <p className="mt-10 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:bg-white/5 dark:text-slate-400">
        Privacidad: el panel no permite leer conversaciones privadas. Los mensajes privados solo se
        moderan cuando existe una denuncia y sin exponer su contenido.
      </p>
    </div>
  );
}

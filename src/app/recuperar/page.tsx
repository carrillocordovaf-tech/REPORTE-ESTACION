"use client";

import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { SetupNotice } from "@/components/setup-notice";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function RecuperarPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Falta configurar Supabase.");
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/nueva-clave")}`,
    });
    if (resetError) setError(resetError.message);
    else setSent(true);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl font-bold">Recuperar contraseña</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Te enviaremos un enlace seguro para establecer una nueva contraseña.
      </p>
      {!isSupabaseConfigured() && <div className="mt-6"><SetupNotice /></div>}

      {sent ? (
        <p className="mt-6 flex gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 size={18} className="shrink-0" /> Revisa tu correo y sigue el enlace recibido.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-ink-800">
          <label className="block text-sm font-medium">
            Correo electrónico
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5" />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" className="w-full rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            Enviar enlace
          </button>
        </form>
      )}
    </div>
  );
}

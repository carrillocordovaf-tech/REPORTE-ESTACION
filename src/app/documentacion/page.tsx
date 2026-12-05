import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Documentación y configuración" };

const steps = [
  {
    title: "1. Crear el proyecto y copiar las claves públicas",
    body: "En Supabase: Project Settings → API. Copia Project URL y la clave publishable (o la anon pública) a .env.local: NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. La clave service_role no se usa en la app ni se sube al repositorio.",
  },
  {
    title: "2. Aplicar las migraciones",
    body: "En Supabase → SQL Editor, ejecuta en orden los bloques 1 a 5, luego BLOQUE_6_CORRECCION_SEGURIDAD.sql y finalmente BLOQUE_7_MIS_REPORTES.sql. Si ya ejecutaste los bloques 1–6, ejecuta únicamente el bloque 7: habilita el borrado de reportes propios, agrega el contador y oculta el reporte ficticio de pruebas sin tocar otras cuentas. El seed registra solo las 26 estaciones operativas; no crea reportes ficticios.",
  },
  {
    title: "3. Habilitar confirmación de correo",
    body: "En Authentication → Providers → Email, deja activada la confirmación. En Authentication → URL Configuration agrega Site URL y Redirect URLs: http://localhost:3000/auth/callback, http://localhost:3000/auth/confirm y las equivalentes de producción. En Email Templates puedes usar {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email para verificar desde cualquier dispositivo.",
  },
  {
    title: "4. Crear el proveedor de Google (Google Cloud)",
    body: "En Google Cloud Console crea un proyecto, habilita Google Identity Services / OAuth2 y configura la pantalla de consentimiento. Crea credenciales de tipo ID de cliente OAuth web y añade como URI de redirección autorizada: https://TU-REF.supabase.co/auth/v1/callback",
  },
  {
    title: "5. Pegar las credenciales en Supabase",
    body: "En Supabase → Authentication → Providers → Google, activa el proveedor y pega Client ID y Client Secret. Guarda. Copia también el Callback URL que muestra Supabase y verifica que coincide exactamente con el autorizado en Google.",
  },
  {
    title: "6. Probar el flujo",
    body: "Reinicia npm run dev, entra a /login y pulsa «Continuar con Google». Tras autorizar, Supabase redirige a /auth/callback, donde se intercambia el código por la sesión. El perfil se crea automáticamente con un disparador en auth.users.",
  },
  {
    title: "7. Producción",
    body: "En Vercel configura NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY y NEXT_PUBLIC_SITE_URL con el dominio real. Añade https://TU-DOMINIO.vercel.app/auth/callback y /auth/confirm a Redirect URLs de Supabase. En Google Cloud el Redirect URI sigue siendo el callback de Supabase (https://TU-REF.supabase.co/auth/v1/callback), no el dominio de Vercel.",
  },
];

export default function DocumentacionPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">Configuración paso a paso</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Guía para dejar Supabase y el inicio de sesión con Google funcionando. Ningún dato secreto se coloca en el repositorio.
      </p>

      <ol className="mt-8 space-y-4">
        {steps.map((step) => (
          <li key={step.title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
            <h2 className="font-semibold text-brand-700 dark:text-brand-400">{step.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-2xl bg-ink-900 p-5 text-sm text-slate-200">
        <h2 className="font-bold text-white">Verificación rápida</h2>
        <p className="mt-2">
          Si al iniciar sesión aparece «Configuración pendiente de Supabase», revisa .env.local y reinicia el servidor.
          Si Google muestra error 400 redirect_uri_mismatch, la URI autorizada no coincide con el Callback URL de Supabase.
        </p>
      </div>

      <p className="mt-6 text-sm">
        <Link href="/estaciones" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
          Volver a las estaciones →
        </Link>
      </p>
    </div>
  );
}

/**
 * Configuración pública de Supabase.
 *
 * Supabase admite dos claves públicas:
 * - `sb_publishable_...` (formato nuevo, recomendado)
 * - la clave anon JWT clásica (`eyJ...`, legada)
 *
 * Ambas son seguras en el cliente: la seguridad real se aplica con RLS.
 * La clave service_role NUNCA se usa en esta aplicación.
 */
type PublicConfig = { url: string; key: string };

function isValidPublicKey(key: string): boolean {
  if (key.includes("TU_CLAVE") || key.includes("TU_PUBLISHABLE")) return false;
  return (
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(key) ||
    /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)
  );
}

export function getSupabasePublicConfig(): PublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return null;
  if (url.includes("TU-PROYECTO")) return null;
  if (!isValidPublicKey(key)) return null;

  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

export function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
}

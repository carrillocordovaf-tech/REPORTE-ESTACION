import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Genera URLs firmadas de corta duración para buckets privados. La operación
 * respeta las políticas RLS del usuario que consulta.
 */
export async function signStorageImages(
  supabase: SupabaseClient,
  bucket: "report-images" | "message-images",
  paths: string[],
  expiresInSeconds = 3600,
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((path) => typeof path === "string" && path.length > 0))];
  if (unique.length === 0) return {};

  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(unique, expiresInSeconds);

  if (error || !data) return {};

  return Object.fromEntries(
    data
      .filter((item) => item.signedUrl)
      .map((item) => [item.path, item.signedUrl as string]),
  );
}

/**
 * Los reportes usan un bucket privado. La app muestra URLs firmadas de corta
 * duración que respetan RLS y el estado de moderación de cada imagen.
 */
export function signReportImages(
  supabase: SupabaseClient,
  paths: string[],
  expiresInSeconds = 3600,
): Promise<Record<string, string>> {
  return signStorageImages(supabase, "report-images", paths, expiresInSeconds);
}

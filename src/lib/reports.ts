/**
 * Reglas puras de propiedad de reportes.
 * Se usan en el servidor y se prueban sin depender de Supabase.
 */
export function canDeleteReport(
  reportUserId: string | null | undefined,
  currentUserId: string | null | undefined,
): boolean {
  return Boolean(currentUserId) && reportUserId === currentUserId;
}

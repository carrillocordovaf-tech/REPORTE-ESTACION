/** Solo acepta rutas internas para evitar open redirects (seguro en cliente y servidor). */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

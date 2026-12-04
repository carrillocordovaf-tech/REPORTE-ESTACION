import { formatDistanceToNowStrict } from "date-fns";
import { es } from "date-fns/locale";

export function timeAgo(iso: string | null): string {
  if (!iso) return "Sin reportes recientes";
  return `hace ${formatDistanceToNowStrict(new Date(iso), {
    locale: es,
    addSuffix: false,
  })}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(new Date(iso));
}

export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
}

/** Elimina etiquetas y deja solo texto plano para mostrar comentarios. */
export function stripHtml(value: string): string {
  return normalizeText(value.replace(/<[^>]*>/g, ""));
}

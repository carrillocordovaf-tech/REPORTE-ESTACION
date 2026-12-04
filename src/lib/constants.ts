import type { CongestionLevel, Direction, WaitBucket } from "@/lib/types";

export const REPORT_WINDOW_MINUTES = 30;

export const CONGESTION_META: Record<
  CongestionLevel,
  { label: string; short: string; color: string; dot: string; text: string; rank: number }
> = {
  green: {
    label: "Poca afluencia",
    short: "Baja",
    color: "bg-emerald-500",
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    rank: 1,
  },
  yellow: {
    label: "Afluencia moderada",
    short: "Moderada",
    color: "bg-yellow-400",
    dot: "bg-yellow-400",
    text: "text-yellow-700 dark:text-yellow-300",
    rank: 2,
  },
  orange: {
    label: "Cola considerable",
    short: "Alta",
    color: "bg-orange-500",
    dot: "bg-orange-500",
    text: "text-orange-700 dark:text-orange-300",
    rank: 3,
  },
  red: {
    label: "Estación congestionada",
    short: "Muy alta",
    color: "bg-red-500",
    dot: "bg-red-500",
    text: "text-red-700 dark:text-red-300",
    rank: 4,
  },
  gray: {
    label: "Sin información reciente",
    short: "Sin datos",
    color: "bg-slate-400",
    dot: "bg-slate-400",
    text: "text-slate-600 dark:text-slate-300",
    rank: 0,
  },
};

export const WAIT_META: Record<WaitBucket, string> = {
  lt5: "Menos de 5 min",
  "5-15": "Entre 5 y 15 min",
  "15-30": "Entre 15 y 30 min",
  "30-60": "Entre 30 y 60 min",
  gt60: "Más de 60 min",
};

export const DIRECTION_META: Record<Direction, string> = {
  north: "Hacia Bayóvar",
  south: "Hacia Villa El Salvador",
};

export const INCIDENT_OPTIONS = [
  "Ninguna",
  "Tren fuera de servicio",
  "Servicio interrumpido",
  "Andén cerrado",
  "Fallos en torniquetes",
  "Iluminación / seguridad",
  "Otro",
] as const;

export const APP_DISCLAIMER =
  "Plataforma colaborativa independiente. No es un canal oficial del Metro de Lima y Callao ni de la ATU.";

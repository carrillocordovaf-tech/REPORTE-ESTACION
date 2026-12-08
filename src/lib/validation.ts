import { z } from "zod";
import { CONGESTION_LEVELS, DIRECTIONS, WAIT_BUCKETS } from "@/lib/types";

export const reportSchema = z.object({
  station_id: z.string().uuid("Selecciona una estación válida"),
  congestion_level: z.enum(CONGESTION_LEVELS.filter((level) => level !== "gray") as [
    "green",
    "yellow",
    "orange",
    "red",
  ]),
  people_count: z.number().int().min(0).max(5000),
  queue_length_m: z.number().int().min(0).max(3000),
  wait_minutes: z.enum(WAIT_BUCKETS),
  direction: z.enum(DIRECTIONS),
  incident_type: z.string().max(80).nullable(),
  comment: z.string().max(500).nullable(),
});

export const messageSchema = z.object({
  body: z.string().trim().min(1, "Escribe un mensaje").max(2000),
  parent_id: z.string().uuid().nullable().optional(),
});

export const idSchema = z.string().uuid("Identificador no válido");

export const reportReasonSchema = z
  .string()
  .trim()
  .min(5, "Explica el motivo con al menos 5 caracteres")
  .max(500, "El motivo no puede superar los 500 caracteres");

export const adminReasonSchema = reportReasonSchema;

export const adminResolutionStatusSchema = z.enum(["resolved", "dismissed"]);

export const adminReportStatusSchema = z.enum(["all", "vigente", "retirado", "vencido"]);

export const adminComplaintStatusSchema = z.enum(["all", "pending", "resolved", "dismissed"]);

export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Mínimo 3 caracteres")
    .max(20, "Máximo 20 caracteres")
    .regex(/^[a-zA-Z0-9_-]+$/, "Solo letras, números, guion y guion bajo"),
  display_name: z.string().trim().min(1).max(60),
});

export type ReportInput = z.infer<typeof reportSchema>;
export type MessageInput = z.infer<typeof messageSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;

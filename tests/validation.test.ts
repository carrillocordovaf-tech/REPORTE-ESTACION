import { describe, expect, it } from "vitest";
import { isValidMessageImagePath } from "@/lib/chat";
import { safeNextPath } from "@/lib/redirect";
import {
  messageSchema,
  profileSchema,
  reportReasonSchema,
  reportSchema,
} from "@/lib/validation";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

describe("validación de formularios", () => {
  it("acepta un reporte válido", () => {
    const result = reportSchema.safeParse({
      station_id: UUID,
      congestion_level: "orange",
      people_count: 120,
      queue_length_m: 80,
      wait_minutes: "15-30",
      direction: "south",
      incident_type: null,
      comment: "Cola larga en el andén",
    });
    expect(result.success).toBe(true);
  });

  it("rechaza niveles de congestión y espera inválidos", () => {
    const base = {
      station_id: UUID,
      congestion_level: "gray",
      people_count: 10,
      queue_length_m: 5,
      wait_minutes: "90",
      direction: "north",
      incident_type: null,
      comment: null,
    };
    expect(reportSchema.safeParse(base).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, congestion_level: "red", wait_minutes: "gt60" }).success).toBe(true);
  });

  it("valida mensajes y nombres de usuario", () => {
    expect(messageSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(messageSchema.safeParse({ body: "Buen día" }).success).toBe(true);
    expect(profileSchema.safeParse({ username: "mi usuario!", display_name: "Mi nombre" }).success).toBe(false);
    expect(profileSchema.safeParse({ username: "mi_usuario-1", display_name: "Mi nombre" }).success).toBe(true);
  });
});

describe("safeNextPath", () => {
  it("solo permite rutas internas", () => {
    expect(safeNextPath("/estaciones")).toBe("/estaciones");
    expect(safeNextPath("https://ejemplo.com", "/")).toBe("/");
    expect(safeNextPath("//ejemplo.com", "/")).toBe("/");
    expect(safeNextPath(null, "/perfil")).toBe("/perfil");
  });
});

describe("rutas de imágenes de mensajes", () => {
  const userId = "123e4567-e89b-12d3-a456-426614174000";
  const conversationId = "123e4567-e89b-12d3-a456-426614174001";
  const chatId = "123e4567-e89b-12d3-a456-426614174002";

  it("acepta la ruta del propio usuario y del ámbito correcto", () => {
    expect(
      isValidMessageImagePath(`${userId}/general/foto.webp`, { type: "general" }, userId),
    ).toBe(true);
    expect(
      isValidMessageImagePath(`${userId}/stations/${chatId}/foto.webp`, { type: "station", id: chatId }, userId),
    ).toBe(true);
    expect(
      isValidMessageImagePath(
        `${userId}/conversations/${conversationId}/foto.webp`,
        { type: "conversation", id: conversationId },
        userId,
      ),
    ).toBe(true);
  });

  it("rechaza rutas de otro usuario, otro ámbito o con navegación", () => {
    expect(isValidMessageImagePath(`otro/general/foto.webp`, { type: "general" }, userId)).toBe(false);
    expect(
      isValidMessageImagePath(
        `${userId}/conversations/${conversationId}/../otra/foto.webp`,
        { type: "conversation", id: conversationId },
        userId,
      ),
    ).toBe(false);
    expect(
      isValidMessageImagePath(`${userId}/stations/${chatId}/foto.webp`, { type: "station", id: "otro" }, userId),
    ).toBe(false);
    expect(
      isValidMessageImagePath(`${userId}/general/`, { type: "general" }, userId),
    ).toBe(false);
    expect(
      isValidMessageImagePath(`${userId}/general/carpeta/foto.webp`, { type: "general" }, userId),
    ).toBe(false);
  });
});

describe("motivo de denuncia", () => {
  it("exige entre 5 y 500 caracteres", () => {
    expect(reportReasonSchema.safeParse("ok").success).toBe(false);
    expect(reportReasonSchema.safeParse("Spam reiterado").success).toBe(true);
    expect(reportReasonSchema.safeParse("x".repeat(501)).success).toBe(false);
  });
});

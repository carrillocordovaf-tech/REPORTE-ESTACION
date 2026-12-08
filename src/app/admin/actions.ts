"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { SETTING_LIMITS, type SettingKey } from "@/lib/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  adminReasonSchema,
  adminResolutionStatusSchema,
  idSchema,
} from "@/lib/validation";

type NoticeType = "success" | "error";

function sectionPath(formData: FormData): string {
  const requested = String(formData.get("redirectTo") ?? "/admin");
  const clean = requested.split("?")[0] ?? "/admin";
  return clean.startsWith("/admin") ? clean : "/admin";
}

function finish(formData: FormData, type: NoticeType, message: string): never {
  const params = new URLSearchParams({ notice: message, noticeType: type });
  redirect(`${sectionPath(formData)}?${params.toString()}`);
}

function refresh(section: string) {
  for (const path of ["/admin", "/admin/auditoria", section]) {
    revalidatePath(path);
  }
}

function readableError(error: { message?: string } | null, fallback: string): string {
  const message = error?.message?.trim();
  if (!message) return fallback;
  // Los mensajes de las RPC ya están redactados en español.
  return message.length > 240 ? fallback : message;
}

export async function setUserSuspension(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("userId") ?? ""));
  const suspended = formData.get("suspended") === "true";
  const reason = String(formData.get("reason") ?? "").trim();

  if (!parsedId.success) {
    finish(formData, "error", "Usuario no válido.");
  }

  const parsedReason = adminReasonSchema.safeParse(reason);
  if (suspended && !parsedReason.success) {
    finish(formData, "error", parsedReason.error.issues[0]?.message ?? "Indica un motivo.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_set_user_suspension", {
    p_user_id: parsedId.data,
    p_suspended: suspended,
    p_reason: suspended ? reason : reason || null,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo actualizar la suspensión."));
  }

  refresh("/admin/usuarios");
  finish(
    formData,
    "success",
    suspended ? "Usuario suspendido y acción registrada." : "Usuario rehabilitado y acción registrada.",
  );
}

export async function setReportVisibility(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("reportId") ?? ""));
  const hidden = formData.get("hidden") === "true";
  const reason = String(formData.get("reason") ?? "").trim();

  if (!parsedId.success) {
    finish(formData, "error", "Reporte no válido.");
  }

  const parsedReason = adminReasonSchema.safeParse(reason);
  if (hidden && !parsedReason.success) {
    finish(formData, "error", parsedReason.error.issues[0]?.message ?? "Indica el motivo del retiro.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_set_report_visibility", {
    p_report_id: parsedId.data,
    p_hidden: hidden,
    p_reason: reason || null,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo moderar el reporte."));
  }

  refresh("/admin/reportes");
  finish(formData, "success", hidden ? "Reporte retirado y acción registrada." : "Reporte restaurado.");
}

export async function resolveContentReport(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("id") ?? ""));
  const parsedStatus = adminResolutionStatusSchema.safeParse(String(formData.get("status") ?? ""));
  const note = String(formData.get("note") ?? "").trim();

  if (!parsedId.success) {
    finish(formData, "error", "Denuncia no válida.");
  }
  if (!parsedStatus.success) {
    finish(formData, "error", "Estado de denuncia no válido.");
  }

  const parsedNote = adminReasonSchema.safeParse(note);
  if (!parsedNote.success) {
    finish(formData, "error", parsedNote.error.issues[0]?.message ?? "Escribe una nota de resolución.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_resolve_content_report", {
    p_id: parsedId.data,
    p_status: parsedStatus.data,
    p_note: note,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo resolver la denuncia."));
  }

  refresh("/admin/denuncias");
  finish(
    formData,
    "success",
    parsedStatus.data === "resolved" ? "Denuncia confirmada y contenido moderado." : "Denuncia desestimada.",
  );
}

export async function setImageModeration(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("imageId") ?? ""));
  const hidden = formData.get("hidden") === "true";
  const reason = String(formData.get("reason") ?? "").trim();

  if (!parsedId.success) {
    finish(formData, "error", "Imagen no válida.");
  }

  const parsedReason = adminReasonSchema.safeParse(reason);
  if (hidden && !parsedReason.success) {
    finish(formData, "error", parsedReason.error.issues[0]?.message ?? "Indica el motivo del retiro.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_set_image_moderation", {
    p_image_id: parsedId.data,
    p_hidden: hidden,
    p_reason: reason || null,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo moderar la imagen."));
  }

  refresh("/admin/imagenes");
  finish(formData, "success", hidden ? "Imagen retirada." : "Imagen restaurada.");
}

export async function deletePublicMessage(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("messageId") ?? ""));
  const reason = String(formData.get("reason") ?? "").trim();

  if (!parsedId.success) {
    finish(formData, "error", "Mensaje no válido.");
  }

  const parsedReason = adminReasonSchema.safeParse(reason);
  if (!parsedReason.success) {
    finish(formData, "error", parsedReason.error.issues[0]?.message ?? "Indica el motivo del retiro.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_delete_public_message", {
    p_message_id: parsedId.data,
    p_reason: reason,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo retirar el mensaje."));
  }

  refresh("/admin/mensajes");
  finish(formData, "success", "Mensaje público retirado y acción registrada.");
}

export async function updateStation(formData: FormData) {
  await requireAdmin();

  const parsedId = idSchema.safeParse(String(formData.get("id") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  const district = String(formData.get("district") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const isActive = formData.get("is_active") === "true";

  if (!parsedId.success) {
    finish(formData, "error", "Estación no válida.");
  }
  if (name.length < 3 || name.length > 80) {
    finish(formData, "error", "El nombre debe tener entre 3 y 80 caracteres.");
  }
  if (district.length > 80 || address.length > 200) {
    finish(formData, "error", "Los datos de la estación son demasiado largos.");
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_update_station", {
    p_station_id: parsedId.data,
    p_name: name,
    p_district: district,
    p_address: address,
    p_is_active: isActive,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo actualizar la estación."));
  }

  refresh("/admin/estaciones");
  finish(formData, "success", "Estación actualizada y acción registrada.");
}

export async function updateSetting(formData: FormData) {
  await requireAdmin();

  const key = String(formData.get("key") ?? "") as SettingKey;
  const limits = SETTING_LIMITS[key];
  const value = Number(String(formData.get("value") ?? "").trim());
  const reason = String(formData.get("reason") ?? "").trim();

  if (!limits) {
    finish(formData, "error", "Configuración no permitida.");
  }
  if (!Number.isInteger(value) || value < limits.min || value > limits.max) {
    finish(formData, "error", `El valor debe ser un entero entre ${limits.min} y ${limits.max}.`);
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    finish(formData, "error", "Falta configurar Supabase.");
  }

  const { error } = await supabase.rpc("admin_update_setting", {
    p_key: key,
    p_value: value,
    p_reason: reason || null,
  });

  if (error) {
    finish(formData, "error", readableError(error, "No se pudo guardar la configuración."));
  }

  refresh("/admin/configuracion");
  finish(formData, "success", "Configuración actualizada y acción registrada.");
}

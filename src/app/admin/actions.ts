"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { USER_ROLES, type UserRole } from "@/lib/types";

function refresh() {
  revalidatePath("/admin");
}

export async function setUserSuspension(formData: FormData) {
  const admin = await requireAdmin();
  if (admin.role !== "admin") return;
  const userId = String(formData.get("userId") ?? "");
  const suspended = formData.get("suspended") === "true";
  if (!userId || userId === admin.id) return;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return;
  await supabase.from("profiles").update({ is_suspended: suspended }).eq("id", userId);
  refresh();
}

export async function setUserRole(formData: FormData) {
  const admin = await requireAdmin();
  if (admin.role !== "admin") return;
  const userId = String(formData.get("userId") ?? "");
  const requested = String(formData.get("role") ?? "") as UserRole;
  if (!userId || userId === admin.id || !USER_ROLES.includes(requested)) return;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return;
  await supabase.from("profiles").update({ role: requested }).eq("id", userId);
  refresh();
}

export async function setReportVisibility(formData: FormData) {
  const admin = await requireAdmin();
  const reportId = String(formData.get("reportId") ?? "");
  const hidden = formData.get("hidden") === "true";
  if (!reportId) return;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return;
  await supabase
    .from("reports")
    .update({ is_hidden: hidden, hidden_by: hidden ? admin.id : null })
    .eq("id", reportId);
  refresh();
}

export async function resolveContentReport(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["resolved", "dismissed"].includes(status)) return;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return;
  await supabase
    .from("content_reports")
    .update({ status, reviewed_by: admin.id, reviewed_at: new Date().toISOString() })
    .eq("id", id);
  refresh();
}

export async function updateStation(formData: FormData) {
  const admin = await requireAdmin();
  if (admin.role !== "admin") return;
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const district = String(formData.get("district") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const isActive = formData.get("is_active") === "true";
  if (!id || name.length < 2) return;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return;
  await supabase
    .from("stations")
    .update({ name, district, address, is_active: isActive })
    .eq("id", id);
  refresh();
}

import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/redirect";
import { isPrimaryAdmin } from "@/lib/roles";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export type SessionUser = { id: string; email: string | null; role: UserRole; isSuspended: boolean };

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  return {
    id: user.id,
    email: user.email ?? null,
    role: (profile?.role as UserRole) ?? "user",
    isSuspended: Boolean(profile?.is_suspended),
  };
}

export async function requireUser(nextPath = "/"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeNextPath(nextPath))}`);
  if (user.isSuspended) redirect("/suspendido");
  return user;
}

/**
 * El panel administrativo pertenece solo a la cuenta principal.
 * La comprobación combina rol admin y correo verificado en el servidor;
 * las políticas RLS y las RPC repiten la validación en la base de datos.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (!isPrimaryAdmin(user)) redirect("/acceso-denegado");
  return user;
}

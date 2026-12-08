import type { UserRole } from "@/lib/types";

/** Cuenta principal única. Debe coincidir con la migración del bloque 8. */
export const PRIMARY_ADMIN_EMAIL = "carrillocordovaf@gmail.com";
export const PRIMARY_ADMIN_ID = "b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6";

export function isPrimaryAdminEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function isPrimaryAdmin(
  user: { id: string; role: UserRole; email: string | null } | null | undefined,
): boolean {
  return Boolean(
    user &&
      user.id === PRIMARY_ADMIN_ID &&
      user.role === "admin" &&
      isPrimaryAdminEmail(user.email),
  );
}

export const ROLE_LABELS: Record<UserRole, string> = {
  user: "Usuario",
  moderator: "Moderador",
  admin: "Administrador",
};

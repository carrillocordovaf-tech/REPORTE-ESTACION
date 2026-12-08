import type { Metadata } from "next";
import { Search, ShieldCheck, UserRound } from "lucide-react";
import { setUserSuspension } from "@/app/admin/actions";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { requireAdmin } from "@/lib/auth";
import type { SearchParams } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import { PRIMARY_ADMIN_ID, ROLE_LABELS } from "@/lib/roles";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export const metadata: Metadata = { title: "Usuarios" };
export const dynamic = "force-dynamic";

type ProfileRow = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_suspended: boolean;
  reputation: number;
  reports_count: number;
  created_at: string;
};

type ModerationRow = {
  user_id: string;
  reason: string;
  suspended_at: string;
  lifted_at: string | null;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const query = first(params.q).trim().slice(0, 80);
  const status = first(params.status);
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    return <EmptyState>Falta configurar Supabase.</EmptyState>;
  }

  let profilesQuery = supabase
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, role, is_suspended, reputation, reports_count, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (query) {
    const safe = query.replace(/[%,()]/g, " ").trim();
    if (safe) profilesQuery = profilesQuery.or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`);
  }
  if (status === "active") profilesQuery = profilesQuery.eq("is_suspended", false);
  if (status === "suspended") profilesQuery = profilesQuery.eq("is_suspended", true);

  const { data: rawProfiles } = await profilesQuery;
  const profiles = (rawProfiles ?? []) as ProfileRow[];

  const ids = profiles.map((profile) => profile.id);
  const { data: rawModeration } = ids.length
    ? await supabase
        .from("user_moderation")
        .select("user_id, reason, suspended_at, lifted_at")
        .in("user_id", ids)
    : { data: [] };
  const moderation = new Map(
    ((rawModeration ?? []) as ModerationRow[]).map((row) => [row.user_id, row]),
  );

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800"
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <Search size={16} /> Buscar usuarios
        </span>
        <label className="min-w-56 flex-1 text-xs font-medium">
          Nombre o usuario
          <input
            name="q"
            defaultValue={query}
            placeholder="Ej. Felix o carrillocordff9fba"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5"
          />
        </label>
        <label className="text-xs font-medium">
          Estado
          <select
            name="status"
            defaultValue={status}
            className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-white/10 dark:bg-white/5"
          >
            <option value="">Todos</option>
            <option value="active">Activos</option>
            <option value="suspended">Suspendidos</option>
          </select>
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
          Filtrar
        </button>
      </form>

      <Section
        title={`Usuarios (${profiles.length})`}
        description="La cuenta principal no puede suspenderse ni cambiar de rol. El resto de cuentas son usuarios."
      >
        {profiles.length === 0 ? (
          <EmptyState>No se encontraron usuarios con esos filtros.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {profiles.map((profile) => {
              const isPrimary = profile.id === PRIMARY_ADMIN_ID;
              const isSelf = profile.id === admin.id;
              const moderationInfo = moderation.get(profile.id);
              const display = profile.display_name || profile.username;

              return (
                <li
                  key={profile.id}
                  className="rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-slate-500 dark:bg-white/10">
                        {profile.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={profile.avatar_url} alt="" className="size-full object-cover" />
                        ) : (
                          <UserRound size={20} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-bold">
                          {display}
                          {isPrimary && (
                            <Badge tone="brand"><ShieldCheck size={11} /> Cuenta principal</Badge>
                          )}
                          <Badge tone={profile.is_suspended ? "danger" : "success"}>
                            {profile.is_suspended ? "Suspendido" : "Activo"}
                          </Badge>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          @{profile.username} · {ROLE_LABELS[profile.role] ?? profile.role}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          ID {profile.id.slice(0, 8)} · Registro {formatDateTime(profile.created_at)} ·{" "}
                          {profile.reports_count} reportes · reputación {profile.reputation}
                        </p>
                        {profile.is_suspended && moderationInfo && (
                          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-200">
                            Motivo: {moderationInfo.reason}
                            {moderationInfo.lifted_at ? " · rehabilitación registrada" : ""}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="w-full sm:w-auto">
                      {isPrimary || isSelf ? (
                        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                          {isPrimary ? "Cuenta protegida por la base de datos" : "No puedes suspender tu propia cuenta"}
                        </p>
                      ) : profile.is_suspended ? (
                        <form action={setUserSuspension} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="userId" value={profile.id} />
                          <input type="hidden" name="suspended" value="false" />
                          <input type="hidden" name="redirectTo" value="/admin/usuarios" />
                          <label className="text-[11px] font-medium">
                            Nota de rehabilitación (opcional)
                            <input
                              name="reason"
                              maxLength={500}
                              className="mt-1 block w-56 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                            />
                          </label>
                          <ConfirmSubmit
                            message={`¿Rehabilitar la cuenta de ${display}?`}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            Rehabilitar
                          </ConfirmSubmit>
                        </form>
                      ) : (
                        <form action={setUserSuspension} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="userId" value={profile.id} />
                          <input type="hidden" name="suspended" value="true" />
                          <input type="hidden" name="redirectTo" value="/admin/usuarios" />
                          <label className="text-[11px] font-medium">
                            Motivo de suspensión (obligatorio)
                            <input
                              name="reason"
                              required
                              minLength={5}
                              maxLength={500}
                              placeholder="Spam, suplantación…"
                              className="mt-1 block w-56 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                            />
                          </label>
                          <ConfirmSubmit
                            message={`¿Suspender la cuenta de ${display}? La acción quedará auditada.`}
                            className="rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                          >
                            Suspender
                          </ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

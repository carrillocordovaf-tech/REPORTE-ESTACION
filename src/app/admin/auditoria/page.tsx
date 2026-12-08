import type { Metadata } from "next";
import { History } from "lucide-react";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import {
  AUDIT_ACTION_LABELS,
  auditActionLabel,
  resolveAdminRange,
  type SearchParams,
} from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Auditoría" };
export const dynamic = "force-dynamic";

type AuditRow = {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  target_label: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const range = resolveAdminRange(params, 90);
  const action = first(params.action);
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  let auditQuery = supabase
    .from("admin_audit_log")
    .select("id, actor_id, actor_email, action, target_type, target_id, target_label, reason, metadata, created_at")
    .gte("created_at", range.fromIso)
    .lte("created_at", range.toIso)
    .order("created_at", { ascending: false })
    .limit(300);

  if (action && action in AUDIT_ACTION_LABELS) auditQuery = auditQuery.eq("action", action);

  const { data: rawRows } = await auditQuery;
  const rows = (rawRows ?? []) as AuditRow[];

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800">
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><History size={16} /> Auditoría</span>
        <label className="text-xs font-medium">
          Desde
          <input type="date" name="from" defaultValue={range.from} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-xs font-medium">
          Hasta
          <input type="date" name="to" defaultValue={range.to} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-xs font-medium">
          Acción
          <select name="action" defaultValue={action} className="mt-1 block min-w-56 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5">
            <option value="">Todas</option>
            {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">Filtrar</button>
      </form>

      <Section
        title={`Registro de acciones (${rows.length})`}
        description="Tabla inmutable: la app no puede editar ni borrar registros de auditoría. Incluye acciones automáticas del sistema."
      >
        {rows.length === 0 ? (
          <EmptyState>No hay acciones registradas en este rango.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.id} className="rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {auditActionLabel(row.action)}
                      <Badge tone={row.action === "auto_ocultar_reporte" ? "warning" : "brand"}>
                        {row.target_type ?? "sistema"}
                      </Badge>
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {row.actor_email ?? "Sistema"} · {formatDateTime(row.created_at)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Objetivo: {row.target_label ?? row.target_id?.slice(0, 12) ?? "—"}
                    </p>
                    {row.reason && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs italic dark:bg-white/5">“{row.reason}”</p>}
                  </div>
                  {row.metadata && Object.keys(row.metadata).length > 0 && (
                    <details className="max-w-full text-xs">
                      <summary className="cursor-pointer font-semibold text-brand-600">Metadatos</summary>
                      <pre className="mt-2 max-h-40 max-w-80 overflow-auto rounded-lg bg-slate-900 p-3 text-[10px] text-slate-100">
                        {JSON.stringify(row.metadata, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

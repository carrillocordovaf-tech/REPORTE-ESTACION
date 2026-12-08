import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const FILES = readdirSync(MIGRATIONS_DIR).sort();

function read(name: string): string {
  return readFileSync(`${MIGRATIONS_DIR}/${name}`, "utf8");
}

describe("migraciones SQL", () => {
  it("están en el orden previsto", () => {
    expect(FILES).toEqual([
      "20261130000000_schema.sql",
      "20261130000001_functions_triggers.sql",
      "20261130000002_rls_policies.sql",
      "20261130000003_storage_realtime.sql",
      "20261203000000_security_hardening.sql",
      "20261205000000_own_reports_management.sql",
      "20261208000000_roles_administration.sql",
    ]);
  });

  it("crea todas las tablas requeridas", () => {
    const sql = read("20261130000000_schema.sql");
    const tables = [
      "profiles",
      "stations",
      "reports",
      "report_confirmations",
      "report_images",
      "station_chats",
      "conversations",
      "conversation_members",
      "messages",
      "notifications",
      "favorites",
      "user_blocks",
      "content_reports",
    ];

    for (const table of tables) {
      expect(sql).toContain(`create table if not exists public.${table}`);
    }
  });

  it("equilibra los delimitadores de funciones PL/pgSQL", () => {
    for (const file of FILES) {
      const delimiters = read(file).match(/\$\$/g) ?? [];
      expect(delimiters.length % 2, file).toBe(0);
    }
  });

  it("habilita RLS en todas las tablas públicas", () => {
    const sql = read("20261130000002_rls_policies.sql");
    const tables = [
      "profiles",
      "stations",
      "reports",
      "report_confirmations",
      "report_images",
      "station_chats",
      "conversations",
      "conversation_members",
      "messages",
      "notifications",
      "favorites",
      "user_blocks",
      "content_reports",
    ];

    for (const table of tables) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
    expect(sql).toContain("create policy");
  });

  it("configura buckets, privilegios y Realtime", () => {
    const sql = read("20261130000003_storage_realtime.sql");
    expect(sql).toContain("storage.buckets");
    expect(sql).toContain("report-images");
    expect(sql).toContain("message-images");
    expect(sql).toContain("avatars");
    expect(sql).toContain("on storage.objects");
    expect(sql).toContain("supabase_realtime");
  });

  it("siembra exactamente 26 estaciones y ningún reporte", () => {
    const seed = readFileSync(fileURLToPath(new URL("../supabase/seed.sql", import.meta.url)), "utf8");
    const rows = seed.split("\n").filter((line) => /^  \('/.test(line));
    expect(rows).toHaveLength(26);
    expect(seed).not.toMatch(/insert into public\.reports/i);
    expect(seed).not.toMatch(/insert into auth\.users/i);
    expect(seed).toContain("on conflict (slug) do nothing");
    expect(seed).not.toMatch(/\);\s*\n\s*on conflict/i);
    expect(seed).toMatch(/\)\s*\n\s*on conflict \(slug\) do nothing;/);
  });

  it("mantiene sincronizado el bloque 6 de corrección de seguridad", () => {
    const migration = read("20261203000000_security_hardening.sql");
    const block = readFileSync(
      fileURLToPath(new URL("../BLOQUE_6_CORRECCION_SEGURIDAD.sql", import.meta.url)),
      "utf8",
    );
    const stripComments = (sql: string) =>
      sql
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim();

    expect(stripComments(block)).toBe(stripComments(migration));
    expect(migration).toContain("creador invita miembros");
    expect(migration).toContain("protect_conversation_membership");
    expect(migration).not.toMatch(/drop\s+table/i);
  });

  it("mantiene sincronizado el bloque 7 de gestión de reportes propios", () => {
    const migration = read("20261205000000_own_reports_management.sql");
    const block = readFileSync(
      fileURLToPath(new URL("../BLOQUE_7_MIS_REPORTES.sql", import.meta.url)),
      "utf8",
    );
    const normalize = (sql: string) =>
      sql
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .map((line) => line.trimEnd())
        .join("\n")
        .replace(/\n{2,}/g, "\n\n")
        .trim();

    expect(normalize(block)).toBe(normalize(migration));
    expect(migration).toMatch(
      /create policy "usuario elimina su reporte" on public\.reports for delete\s+using \(user_id = auth\.uid\(\)\);/,
    );
    expect(migration).toContain("decrement_reports_count");
    expect(migration).toContain("after delete on public.reports");
    expect(migration).not.toMatch(/for delete[\s\S]*?public\.is_(admin|moderator)\(\)/);
  });

  it("mantiene sincronizado el bloque 8 de roles y administración", () => {
    const migration = read("20261208000000_roles_administration.sql");
    const block = readFileSync(
      fileURLToPath(new URL("../BLOQUE_8_ROLES_ADMINISTRACION.sql", import.meta.url)),
      "utf8",
    );
    const normalize = (sql: string) =>
      sql
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .map((line) => line.trimEnd())
        .join("\n")
        .replace(/\n{2,}/g, "\n\n")
        .trim();

    const unwrapped = block.replace(/^\s*begin;\s*/i, "").replace(/\s*commit;\s*$/i, "");
    expect(normalize(unwrapped)).toBe(normalize(migration));
    expect(migration).toContain("b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6");
    expect(migration).toContain("carrillocordovaf@gmail.com");
    expect(migration).toContain("admin_set_user_suspension");
    expect(migration).toContain("admin_audit_log");
    expect(migration).toContain("app_settings");
    expect(migration).toContain("user_moderation");
    expect(migration).toContain("update storage.buckets set public = false where id = 'report-images'");
    expect(migration).not.toMatch(/drop\s+table/i);
    expect(migration).not.toMatch(/delete\s+from/i);
  });

  it("protege la cuenta principal y retira el acceso administrativo a lo privado", () => {
    const sql = read("20261208000000_roles_administration.sql");
    expect(sql).toContain("protect_primary_admin_fields");
    expect(sql).toContain("protect_primary_admin_delete");
    expect(sql).toContain("prevent_self_role_change");

    const messagesPolicy = sql.match(/create policy "mensajes autorizados"[\s\S]*?;/)?.[0] ?? "";
    const conversationsPolicy =
      sql.match(/create policy "conversaciones de miembros"[\s\S]*?;/)?.[0] ?? "";
    expect(messagesPolicy).toContain("public.can_access_conversation(conversation_id)");
    expect(messagesPolicy).not.toContain("is_admin");
    expect(messagesPolicy).not.toContain("is_moderator");
    expect(conversationsPolicy).not.toContain("is_admin");

    expect(sql).toContain("revoke all on function public.admin_set_user_suspension");
    expect(sql).toContain("grant execute on function public.admin_set_user_suspension");
  });

  it("conserva el rol heredado moderator sin privilegios administrativos", () => {
    const sql = read("20261208000000_roles_administration.sql");

    expect(sql).toContain("new.role not in ('user', 'moderator', 'admin')");
    expect(sql).toContain("and role = 'admin';");
    expect(sql).not.toMatch(/and role <> 'user';/);
    expect(sql).toContain("role in ('user', 'moderator')");

    const policies = sql.match(/create policy[\s\S]*?;/g) ?? [];
    expect(policies.length).toBeGreaterThan(0);
    for (const policy of policies) {
      expect(policy).not.toContain("is_moderator");
    }

    expect(sql).toContain("select public.current_user_role() in ('moderator', 'admin')");
  });

  it("no contiene sentencias que borren tablas ni datos existentes", () => {
    const allSql = [...FILES.map(read), readFileSync(fileURLToPath(new URL("../supabase/seed.sql", import.meta.url)), "utf8")].join("\n");

    expect(allSql).not.toMatch(/drop\s+table/i);
    expect(allSql).not.toMatch(/delete\s+from/i);
    expect(allSql).not.toMatch(/truncate\s+/i);
    expect(allSql).not.toMatch(/drop\s+schema/i);
    expect(allSql).not.toMatch(/drop\s+column/i);
  });
});

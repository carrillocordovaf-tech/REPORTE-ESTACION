-- REVERSIÓN MANUAL DEL BLOQUE 8
-- Uso: ejecutar SOLO si necesitas desactivar la administración del bloque 8.
-- Conserva tablas, columnas y datos nuevos para no perder auditoría ni motivos
-- de suspensión. No restaura el acceso administrativo a conversaciones privadas
-- porque esa exposición era un riesgo de privacidad.
-- Haz una copia de seguridad antes de ejecutar.

begin;

drop trigger if exists profiles_enforce_single_admin on public.profiles;
drop trigger if exists profiles_protect_primary_admin on public.profiles;
drop trigger if exists profiles_protect_primary_delete on public.profiles;
drop trigger if exists profiles_prevent_self_role on public.profiles;
drop trigger if exists reports_prevent_duplicates on public.reports;
drop trigger if exists content_reports_prevent_duplicates on public.content_reports;
drop index if exists public.content_reports_unique_reporter_target_idx;

drop function if exists public.admin_update_setting(text, jsonb, text);
drop function if exists public.admin_update_station(uuid, text, text, text, boolean);
drop function if exists public.admin_delete_public_message(uuid, text);
drop function if exists public.admin_set_image_moderation(uuid, boolean, text);
drop function if exists public.admin_resolve_content_report(uuid, text, text);
drop function if exists public.admin_set_report_visibility(uuid, boolean, text);
drop function if exists public.admin_set_user_suspension(uuid, boolean, text);
drop function if exists public.log_admin_action(text, text, text, text, text, jsonb);

drop function if exists public.prevent_duplicate_reports();
drop function if exists public.prevent_duplicate_content_reports();
drop function if exists public.prevent_self_role_change();
drop function if exists public.protect_primary_admin_delete();
drop function if exists public.protect_primary_admin_fields();
drop function if exists public.enforce_single_admin();
drop function if exists public.is_primary_admin_profile(uuid);

-- Restaura la función de administrador anterior (por rol) y la de moderación.
-- Sin esto, is_admin() seguiría apuntando a is_primary_admin_profile(), que se
-- elimina arriba, y cualquier política RLS fallaría.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_user_role() = 'admin';
$$;

create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_user_role() in ('moderator', 'admin');
$$;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_moderator() to anon, authenticated;

-- Si vuelves a una versión de la app que usa URLs públicas para report-images,
-- descomenta la siguiente línea. La versión del bloque 8 usa URLs firmadas.
-- update storage.buckets set public = true where id = 'report-images';

commit;

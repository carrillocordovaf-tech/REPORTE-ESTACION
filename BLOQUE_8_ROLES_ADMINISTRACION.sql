begin;
-- FASE 8 · Roles, administración única, auditoría y privacidad
-- Incremental sobre los bloques 1–7. No repite tablas existentes, no borra
-- datos y reutiliza profiles, reports, report_images, content_reports y
-- messages. Todo el SQL es idempotente.
--
-- Verificación previa recomendada en el SQL Editor:
--   select u.id, u.email, p.username, p.role
--   from auth.users u
--   join public.profiles p on p.id = u.id
--   where lower(u.email) = 'carrillocordovaf@gmail.com';
-- El id debe ser b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6. Si no coincide,
-- detente y corrige la constante antes de aplicar este bloque.

-- ---------------------------------------------------------------------------
-- 1. Columnas no destructivas de moderación
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists hidden_reason text;
alter table public.reports
  add column if not exists hidden_at timestamptz;
alter table public.content_reports
  add column if not exists resolution_note text;

create index if not exists reports_hidden_created_idx
  on public.reports (is_hidden, created_at desc);

-- Evita denuncias duplicadas del mismo usuario contra el mismo contenido.
-- Si una base antigua ya tuviera duplicados, NO se borra ningún dato: se omite
-- la creación del índice y el trigger siguiente impide que se acumulen nuevos.
do $$
begin
  -- Evita que una denuncia nueva entre mientras se comprueba el índice.
  lock table public.content_reports in share row exclusive mode;

  if exists (
    select 1
    from public.content_reports
    group by reporter_id, coalesce(message_id, report_id, report_image_id)
    having count(*) > 1
  ) then
    raise notice 'Hay denuncias duplicadas previas: se omite el índice único y se activa el trigger antiduplicados.';
  else
    execute 'create unique index if not exists content_reports_unique_reporter_target_idx
      on public.content_reports (reporter_id, (coalesce(message_id, report_id, report_image_id)))';
  end if;
end $$;

create or replace function public.prevent_duplicate_content_reports()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Serializa las denuncias simultáneas del mismo usuario contra el mismo
  -- contenido, incluso si el índice único no pudo crearse por duplicados viejos.
  perform pg_advisory_xact_lock(
    hashtextextended(
      'report:' || new.reporter_id::text || ':'
        || coalesce(new.message_id, new.report_id, new.report_image_id)::text,
      0
    )
  );

  if exists (
    select 1
    from public.content_reports cr
    where cr.reporter_id = new.reporter_id
      and coalesce(cr.message_id, cr.report_id, cr.report_image_id)
        = coalesce(new.message_id, new.report_id, new.report_image_id)
  ) then
    raise exception 'Ya denunciaste este contenido.';
  end if;
  return new;
end;
$$;

drop trigger if exists content_reports_prevent_duplicates on public.content_reports;
create trigger content_reports_prevent_duplicates before insert on public.content_reports
  for each row execute function public.prevent_duplicate_content_reports();

-- ---------------------------------------------------------------------------
-- 2. Motivo privado de suspensión (solo el administrador puede leerlo)
-- ---------------------------------------------------------------------------
create table if not exists public.user_moderation (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 500),
  suspended_by uuid references public.profiles(id) on delete set null,
  suspended_at timestamptz not null default now(),
  lifted_by uuid references public.profiles(id) on delete set null,
  lifted_at timestamptz
);

alter table public.user_moderation enable row level security;

drop policy if exists "moderacion de usuarios solo admin" on public.user_moderation;
create policy "moderacion de usuarios solo admin" on public.user_moderation for select
  using (public.is_admin());

comment on table public.user_moderation is
  'Motivo privado de suspensión. Solo el administrador principal puede consultarlo.';

-- ---------------------------------------------------------------------------
-- 3. Configuración operativa aplicada por la base de datos
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key check (char_length(key) between 3 and 60),
  value jsonb not null,
  description text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value, description)
values
  ('max_reports_per_10_minutes', '3'::jsonb, 'Máximo de reportes por usuario en 10 minutos.'),
  ('max_messages_per_minute', '20'::jsonb, 'Máximo de mensajes por usuario en un minuto.'),
  ('auto_hide_contradictions', '3'::jsonb, 'Contradicciones mínimas para ocultar automáticamente un reporte.')
on conflict (key) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists "configuracion solo admin" on public.app_settings;
create policy "configuracion solo admin" on public.app_settings for select
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. Auditoría inmutable de acciones administrativas
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null check (char_length(action) between 2 and 60),
  target_type text check (char_length(target_type) <= 40),
  target_id text,
  target_label text check (char_length(target_label) <= 200),
  reason text check (char_length(reason) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_action_idx
  on public.admin_audit_log (action, created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "auditoria solo admin" on public.admin_audit_log;
create policy "auditoria solo admin" on public.admin_audit_log for select
  using (public.is_admin());

comment on table public.admin_audit_log is
  'Registro inmutable de acciones del administrador principal. No tiene políticas de escritura directa.';

-- ---------------------------------------------------------------------------
-- 5. Identidad única del administrador principal
-- ---------------------------------------------------------------------------
create or replace function public.is_primary_admin_profile(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6'
    and exists (
      select 1
      from auth.users u
      where u.id = p_id
        and lower(u.email) = 'carrillocordovaf@gmail.com'
    );
$$;

-- La verificación de administrador exige simultáneamente el UUID, el correo
-- principal y el rol admin del perfil. Así una cuenta con rol admin heredado,
-- o un perfil manipulado, no obtiene acceso por RLS ni por las RPC.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_primary_admin_profile(auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    );
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- Solo puede existir una cuenta con rol admin: la cuenta principal.
-- El valor heredado 'moderator' se acepta para no romper cuentas existentes,
-- pero no otorga acceso al panel ni privilegios RLS en este bloque.
create or replace function public.enforce_single_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role not in ('user', 'moderator', 'admin') then
    raise exception 'Rol no permitido. Usa user o admin.';
  end if;

  if new.role = 'admin' and not public.is_primary_admin_profile(new.id) then
    raise exception 'Solo la cuenta principal puede tener el rol admin.';
  end if;

  return new;
end;
$$;

-- La cuenta principal no puede suspender ni degradar su propio rol.
create or replace function public.protect_primary_admin_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_primary_admin_profile(old.id) then
    if new.role is distinct from 'admin' then
      raise exception 'La cuenta principal no puede perder el rol admin.';
    end if;
    if new.is_suspended then
      raise exception 'La cuenta principal no puede ser suspendida.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_primary_admin_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_primary_admin_profile(old.id) then
    raise exception 'La cuenta principal no puede eliminarse.';
  end if;
  return old;
end;
$$;

-- Ningún usuario puede cambiar su propio rol desde el cliente.
create or replace function public.prevent_self_role_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and auth.uid() = old.id
     and new.role is distinct from old.role then
    raise exception 'No puedes modificar tu propio rol.';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Funciones administrativas con validación, transacción y auditoría
-- ---------------------------------------------------------------------------
create or replace function public.log_admin_action(
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_target_label text default null,
  p_reason text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_email text;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede registrar acciones.';
  end if;

  select email into v_email from auth.users where id = auth.uid();

  insert into public.admin_audit_log (
    actor_id, actor_email, action, target_type, target_id, target_label, reason, metadata
  ) values (
    auth.uid(), v_email, left(p_action, 60), p_target_type, p_target_id,
    left(p_target_label, 200), left(nullif(trim(p_reason), ''), 500), coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.admin_set_user_suspension(
  p_user_id uuid,
  p_suspended boolean,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_target public.profiles%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_label text;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede suspender usuarios.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'No puedes suspender tu propia cuenta.';
  end if;
  if public.is_primary_admin_profile(p_user_id) then
    raise exception 'La cuenta principal no puede suspenderse.';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Usuario no encontrado.';
  end if;
  v_label := coalesce(nullif(v_target.display_name, ''), v_target.username);

  if p_suspended then
    if v_reason is null or char_length(v_reason) < 5 then
      raise exception 'Indica un motivo de suspensión de al menos 5 caracteres.';
    end if;

    update public.profiles
    set is_suspended = true
    where id = p_user_id;

    insert into public.user_moderation (user_id, reason, suspended_by, suspended_at, lifted_by, lifted_at)
    values (p_user_id, v_reason, auth.uid(), now(), null, null)
    on conflict (user_id) do update
      set reason = excluded.reason,
          suspended_by = excluded.suspended_by,
          suspended_at = now(),
          lifted_by = null,
          lifted_at = null;

    perform public.log_admin_action(
      'suspender_usuario', 'usuario', p_user_id::text, v_label, v_reason, '{}'::jsonb
    );
  else
    update public.profiles
    set is_suspended = false
    where id = p_user_id;

    update public.user_moderation
    set lifted_by = auth.uid(), lifted_at = now()
    where user_id = p_user_id and lifted_at is null;

    perform public.log_admin_action(
      'rehabilitar_usuario', 'usuario', p_user_id::text, v_label,
      coalesce(v_reason, 'Rehabilitación manual'), '{}'::jsonb
    );
  end if;
end;
$$;

create or replace function public.admin_set_report_visibility(
  p_report_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_station text;
  v_report public.reports%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede moderar reportes.';
  end if;
  if p_hidden and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'Indica el motivo de retiro con al menos 5 caracteres.';
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'Reporte no encontrado.';
  end if;
  select name into v_station from public.stations where id = v_report.station_id;

  update public.reports
  set is_hidden = p_hidden,
      hidden_by = case when p_hidden then auth.uid() else null end,
      hidden_reason = case when p_hidden then v_reason else null end,
      hidden_at = case when p_hidden then now() else null end
  where id = p_report_id;

  perform public.log_admin_action(
    case when p_hidden then 'retirar_reporte' else 'restaurar_reporte' end,
    'reporte', p_report_id::text, coalesce(v_station, 'Estación'),
    v_reason, jsonb_build_object('is_hidden', p_hidden)
  );
end;
$$;

create or replace function public.admin_resolve_content_report(
  p_id uuid,
  p_status text,
  p_note text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_item public.content_reports%rowtype;
  v_target_type text;
  v_target_id text;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede resolver denuncias.';
  end if;
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Estado de denuncia no válido.';
  end if;
  if v_note is null or char_length(v_note) < 5 then
    raise exception 'Escribe una nota de resolución de al menos 5 caracteres.';
  end if;

  select * into v_item from public.content_reports where id = p_id for update;
  if not found then
    raise exception 'Denuncia no encontrada.';
  end if;

  if v_item.report_id is not null then
    v_target_type := 'reporte';
    v_target_id := v_item.report_id::text;
  elsif v_item.message_id is not null then
    v_target_type := 'mensaje';
    v_target_id := v_item.message_id::text;
  else
    v_target_type := 'imagen';
    v_target_id := v_item.report_image_id::text;
  end if;

  if p_status = 'resolved' then
    if v_item.report_id is not null then
      update public.reports
      set is_hidden = true,
          hidden_by = auth.uid(),
          hidden_reason = 'Denuncia confirmada: ' || v_note,
          hidden_at = now()
      where id = v_item.report_id;
    elsif v_item.message_id is not null then
      -- No se lee el contenido de conversaciones privadas: solo se marca el
      -- mensaje denunciado como eliminado.
      update public.messages
      set is_deleted = true
      where id = v_item.message_id;
    elsif v_item.report_image_id is not null then
      update public.report_images
      set moderation_status = 'hidden'
      where id = v_item.report_image_id;
    end if;
  end if;

  update public.content_reports
  set status = p_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      resolution_note = v_note
  where id = p_id;

  perform public.log_admin_action(
    case when p_status = 'resolved' then 'confirmar_denuncia' else 'desestimar_denuncia' end,
    'denuncia', p_id::text, v_target_type || ' ' || left(v_target_id, 8),
    v_note, jsonb_build_object('target_type', v_target_type, 'target_id', v_target_id)
  );
end;
$$;

create or replace function public.admin_set_image_moderation(
  p_image_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_path text;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede moderar imágenes.';
  end if;
  if p_hidden and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'Indica el motivo de retiro de la imagen.';
  end if;

  select storage_path into v_path from public.report_images where id = p_image_id for update;
  if not found then
    raise exception 'Imagen no encontrada.';
  end if;

  update public.report_images
  set moderation_status = case when p_hidden then 'hidden' else 'visible' end
  where id = p_image_id;

  perform public.log_admin_action(
    case when p_hidden then 'retirar_imagen' else 'restaurar_imagen' end,
    'imagen', p_image_id::text, left(v_path, 80), v_reason,
    jsonb_build_object('moderation_status', case when p_hidden then 'hidden' else 'visible' end)
  );
end;
$$;

create or replace function public.admin_delete_public_message(
  p_message_id uuid,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_message public.messages%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede moderar el chat público.';
  end if;
  if v_reason is null or char_length(v_reason) < 5 then
    raise exception 'Indica el motivo de retiro del mensaje.';
  end if;

  select * into v_message from public.messages where id = p_message_id for update;
  if not found then
    raise exception 'Mensaje no encontrado.';
  end if;
  -- Los mensajes privados solo se moderan a través de una denuncia.
  if v_message.conversation_id is not null then
    raise exception 'Este mensaje pertenece a una conversación privada. Modéralo solo mediante una denuncia.';
  end if;

  update public.messages set is_deleted = true where id = p_message_id;

  perform public.log_admin_action(
    'retirar_mensaje_publico', 'mensaje', p_message_id::text,
    left(coalesce(v_message.body, 'Foto'), 80), v_reason, '{}'::jsonb
  );
end;
$$;

create or replace function public.admin_update_station(
  p_station_id uuid,
  p_name text,
  p_district text,
  p_address text,
  p_is_active boolean
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_district text := trim(coalesce(p_district, ''));
  v_address text := trim(coalesce(p_address, ''));
  v_old public.stations%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede modificar estaciones.';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 80 then
    raise exception 'El nombre de la estación no es válido.';
  end if;
  if char_length(v_district) > 80 or char_length(v_address) > 200 then
    raise exception 'Los datos de la estación son demasiado largos.';
  end if;

  select * into v_old from public.stations where id = p_station_id for update;
  if not found then
    raise exception 'Estación no encontrada.';
  end if;

  update public.stations
  set name = v_name, district = v_district, address = v_address, is_active = p_is_active
  where id = p_station_id;

  perform public.log_admin_action(
    'actualizar_estacion', 'estacion', p_station_id::text, v_name, null,
    jsonb_build_object(
      'before', jsonb_build_object('name', v_old.name, 'district', v_old.district, 'address', v_old.address, 'is_active', v_old.is_active),
      'after', jsonb_build_object('name', v_name, 'district', v_district, 'address', v_address, 'is_active', p_is_active)
    )
  );
end;
$$;

create or replace function public.admin_update_setting(
  p_key text,
  p_value jsonb,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_old public.app_settings%rowtype;
  v_number integer;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador principal puede modificar la configuración.';
  end if;
  if p_key not in ('max_reports_per_10_minutes', 'max_messages_per_minute', 'auto_hide_contradictions') then
    raise exception 'Configuración no permitida.';
  end if;
  if jsonb_typeof(p_value) <> 'number' then
    raise exception 'El valor debe ser numérico.';
  end if;

  v_number := (p_value #>> '{}')::integer;

  if p_key = 'max_reports_per_10_minutes' and v_number not between 1 and 20 then
    raise exception 'El límite de reportes debe estar entre 1 y 20.';
  elsif p_key = 'max_messages_per_minute' and v_number not between 1 and 120 then
    raise exception 'El límite de mensajes debe estar entre 1 y 120.';
  elsif p_key = 'auto_hide_contradictions' and v_number not between 1 and 50 then
    raise exception 'El umbral de contradicciones debe estar entre 1 y 50.';
  end if;

  select * into v_old from public.app_settings where key = p_key for update;
  if not found then
    raise exception 'Configuración no encontrada.';
  end if;

  update public.app_settings
  set value = p_value, updated_by = auth.uid(), updated_at = now()
  where key = p_key;

  perform public.log_admin_action(
    'actualizar_configuracion', 'configuracion', p_key, p_key,
    coalesce(nullif(trim(p_reason), ''), 'Ajuste operativo'),
    jsonb_build_object('before', v_old.value, 'after', p_value)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Límites y duplicados (reemplaza la función del bloque 2)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recent_count integer;
  max_items integer;
  window_interval interval;
begin
  if tg_table_name not in ('reports', 'messages') then
    return new;
  end if;

  -- Bloqueo por usuario y tabla durante la transacción. Sin él, dos solicitudes
  -- simultáneas podrían leer el mismo conteo y superar el límite.
  perform pg_advisory_xact_lock(
    hashtextextended('rate:' || tg_table_name || ':' || new.user_id::text, 0)
  );

  if tg_table_name = 'reports' then
    select coalesce((
      select (value #>> '{}')::integer from public.app_settings
      where key = 'max_reports_per_10_minutes'
    ), 3) into max_items;
    window_interval := interval '10 minutes';
  else
    select coalesce((
      select (value #>> '{}')::integer from public.app_settings
      where key = 'max_messages_per_minute'
    ), 20) into max_items;
    window_interval := interval '1 minute';
  end if;

  execute format(
    'select count(*) from public.%I where user_id = $1 and created_at > $2',
    tg_table_name
  ) into recent_count using new.user_id, now() - window_interval;

  if recent_count >= max_items then
    raise exception 'Demasiadas publicaciones en poco tiempo. Intenta nuevamente en unos minutos.';
  end if;

  return new;
end;
$$;

create or replace function public.prevent_duplicate_reports()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Mismo bloqueo que usa el límite de frecuencia: serializa las publicaciones
  -- del usuario para que dos reportes idénticos simultáneos no pasen la prueba.
  perform pg_advisory_xact_lock(
    hashtextextended('rate:reports:' || new.user_id::text, 0)
  );

  if exists (
    select 1
    from public.reports r
    where r.user_id = new.user_id
      and r.station_id = new.station_id
      and r.congestion_level = new.congestion_level
      and r.people_count = new.people_count
      and r.wait_minutes = new.wait_minutes
      and r.direction = new.direction
      and r.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'Ya publicaste un reporte idéntico hace pocos minutos.';
  end if;
  return new;
end;
$$;

drop trigger if exists reports_prevent_duplicates on public.reports;
create trigger reports_prevent_duplicates before insert on public.reports
  for each row execute function public.prevent_duplicate_reports();

-- ---------------------------------------------------------------------------
-- 8. Moderación automática por contradicciones (sin borrar reportes)
-- ---------------------------------------------------------------------------
create or replace function public.recompute_report_stats()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target uuid := coalesce(new.report_id, old.report_id);
  v_confirms integer;
  v_contradicts integer;
  v_threshold integer;
  v_was_hidden boolean;
  v_should_hide boolean;
begin
  select count(*) filter (where vote = 1), count(*) filter (where vote = -1)
  into v_confirms, v_contradicts
  from public.report_confirmations
  where report_id = target;

  select coalesce((
    select (value #>> '{}')::integer from public.app_settings
    where key = 'auto_hide_contradictions'
  ), 3) into v_threshold;

  select is_hidden into v_was_hidden from public.reports where id = target;

  v_should_hide := coalesce(v_was_hidden, false)
    or (v_contradicts >= v_threshold and v_contradicts > v_confirms * 2);

  update public.reports r
  set confirmations_count = v_confirms,
      contradictions_count = v_contradicts,
      reliability_score = public.calculate_db_reliability(target),
      is_hidden = v_should_hide,
      hidden_reason = case
        when v_should_hide and not coalesce(v_was_hidden, false)
          then 'Ocultado automáticamente por contradicciones de la comunidad.'
        else r.hidden_reason
      end,
      hidden_at = case
        when v_should_hide and not coalesce(v_was_hidden, false) then now()
        else r.hidden_at
      end
  where r.id = target;

  if v_should_hide and not coalesce(v_was_hidden, false) then
    insert into public.admin_audit_log (
      actor_id, actor_email, action, target_type, target_id, target_label, reason
    ) values (
      null, 'sistema', 'auto_ocultar_reporte', 'reporte', target::text,
      'Reporte ' || left(target::text, 8), 'Contradicciones de la comunidad'
    );
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Perfil automático: solo el correo principal nace como admin
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base_name text;
  candidate text;
  attempt integer := 0;
  assigned_role text := 'user';
begin
  -- El rol admin exige el UUID y el correo principal. Si solo coincidiera el
  -- correo con otro UUID, el trigger de administrador único lo rechazaría y el
  -- registro fallaría; por eso se comprueban ambos datos aquí.
  if new.id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6'
     and lower(coalesce(new.email, '')) = 'carrillocordovaf@gmail.com' then
    assigned_role := 'admin';
  end if;

  base_name := regexp_replace(
    coalesce(nullif(split_part(new.email, '@', 1), ''), 'usuario'),
    '[^a-zA-Z0-9_-]', '', 'g'
  );
  if char_length(base_name) < 3 then
    base_name := 'usuario' || base_name;
  end if;
  base_name := left(base_name, 12);

  loop
    attempt := attempt + 1;
    candidate := base_name || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
    begin
      insert into public.profiles (id, username, display_name, avatar_url, role)
      values (
        new.id,
        candidate,
        coalesce(new.raw_user_meta_data ->> 'full_name', ''),
        new.raw_user_meta_data ->> 'avatar_url',
        assigned_role
      );
      exit;
    exception when unique_violation then
      if attempt >= 4 then raise; end if;
    end;
  end loop;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Regularización de roles existentes y bloqueo de escalamiento
-- ---------------------------------------------------------------------------
-- La cuenta principal obtiene admin solo si coinciden UUID y correo.
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and p.id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6'
  and lower(u.email) = 'carrillocordovaf@gmail.com';

-- Cualquier otra cuenta con rol admin vuelve a user. Los roles 'moderator'
-- heredados se conservan tal cual para no romper datos existentes; el bloque 8
-- ya no crea moderadores ni les concede acceso al panel o privilegios RLS.
update public.profiles
set role = 'user'
where id <> 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6'
  and role = 'admin';

update public.profiles
set is_suspended = false
where id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6';

drop trigger if exists profiles_enforce_single_admin on public.profiles;
create trigger profiles_enforce_single_admin before insert or update on public.profiles
  for each row execute function public.enforce_single_admin();

drop trigger if exists profiles_protect_primary_admin on public.profiles;
create trigger profiles_protect_primary_admin before update on public.profiles
  for each row execute function public.protect_primary_admin_fields();

drop trigger if exists profiles_protect_primary_delete on public.profiles;
create trigger profiles_protect_primary_delete before delete on public.profiles
  for each row execute function public.protect_primary_admin_delete();

drop trigger if exists profiles_prevent_self_role on public.profiles;
create trigger profiles_prevent_self_role before update on public.profiles
  for each row execute function public.prevent_self_role_change();

-- ---------------------------------------------------------------------------
-- 11. RLS: administrador único y fin del acceso indiscriminado a lo privado
-- ---------------------------------------------------------------------------
-- Perfiles: el admin no modifica directamente; usa RPC auditadas.
drop policy if exists "admin gestiona perfiles" on public.profiles;

-- El usuario solo edita su propio perfil y debe conservar exactamente su rol
-- actual. Esto permite que el administrador principal edite sus datos, que una
-- cuenta heredada 'moderator' siga editando los suyos y que nadie pueda
-- ascender de rol desde el cliente. Los triggers del bloque 8 lo refuerzan.
drop policy if exists "perfil propio" on public.profiles;
create policy "perfil propio" on public.profiles for update
  using (id = auth.uid() and not public.is_suspended())
  with check (
    id = auth.uid()
    and role = public.current_user_role()
    and is_suspended = false
  );

-- Reportes: el admin ve todo, pero solo oculta/restaura mediante RPC.
drop policy if exists "reportes visibles" on public.reports;
create policy "reportes visibles" on public.reports for select
  using (not is_hidden or user_id = auth.uid() or public.is_admin());

drop policy if exists "moderador oculta reportes" on public.reports;

-- Estaciones: la escritura directa se retira para que todo cambio pase por la
-- RPC auditada. La lectura pública se conserva. También se revocan los permisos
-- de escritura heredados del bloque 2.
drop policy if exists "admin gestiona estaciones" on public.stations;
revoke insert, update, delete on public.stations from anon, authenticated;

-- Imágenes de reportes: el admin puede revisarlas y moderarlas por RPC. Una
-- imagen visible solo se lista si su reporte no está retirado; el autor y el
-- admin conservan acceso. La descarga real exige además una URL firmada.
drop policy if exists "imagenes visibles" on public.report_images;
create policy "imagenes visibles" on public.report_images for select
  using (
    public.is_admin()
    or report_images.uploaded_by = auth.uid()
    or (
      report_images.moderation_status = 'visible'
      and exists (
        select 1
        from public.reports r
        where r.id = report_images.report_id
          and r.is_hidden = false
      )
    )
  );

drop policy if exists "usuario elimina su imagen" on public.report_images;
create policy "usuario elimina su imagen" on public.report_images for delete
  using (report_images.uploaded_by = auth.uid());

-- Conversaciones privadas: se elimina el acceso administrativo general. Solo
-- el creador y los miembros con invitación pendiente o aceptada pueden ver la
-- conversación; un miembro rechazado o un tercero no tienen acceso.
drop policy if exists "conversaciones de miembros" on public.conversations;
create policy "conversaciones de miembros" on public.conversations for select
  using (
    conversations.created_by = auth.uid()
    or exists (
      select 1
      from public.conversation_members m
      where m.conversation_id = conversations.id
        and m.user_id = auth.uid()
        and m.status in ('pending', 'accepted')
    )
  );

drop policy if exists "actualizar conversacion" on public.conversations;
create policy "actualizar conversacion" on public.conversations for update
  using (conversations.created_by = auth.uid())
  with check (conversations.created_by = auth.uid());

drop policy if exists "miembros visibles" on public.conversation_members;
create policy "miembros visibles" on public.conversation_members for select
  using (
    conversation_members.user_id = auth.uid()
    or public.can_access_conversation(conversation_members.conversation_id)
  );

drop policy if exists "aceptar o rechazar invitacion" on public.conversation_members;
create policy "aceptar o rechazar invitacion" on public.conversation_members for update
  using (
    conversation_members.user_id = auth.uid()
    and conversation_members.status = 'pending'
    and not public.is_suspended()
  )
  with check (
    conversation_members.user_id = auth.uid()
    and conversation_members.status in ('accepted', 'declined')
    and conversation_members.is_admin = false
  );

drop policy if exists "salir de conversacion" on public.conversation_members;
create policy "salir de conversacion" on public.conversation_members for delete
  using (conversation_members.user_id = auth.uid());

-- Mensajes: nadie puede leer conversaciones privadas por ser administrador.
-- El chat general y por estación sigue siendo público para sesiones válidas.
-- Una conversación privada exige ser miembro aceptado y sin bloqueo; el autor
-- conserva acceso a sus propios mensajes.
drop policy if exists "mensajes autorizados" on public.messages;
create policy "mensajes autorizados" on public.messages for select
  using (
    (
      not messages.is_deleted
      and (
        (
          messages.conversation_id is null
          and messages.station_chat_id is null
          and auth.uid() is not null
        )
        or (
          messages.station_chat_id is not null
          and messages.conversation_id is null
          and auth.uid() is not null
        )
        or (
          messages.conversation_id is not null
          and public.can_access_conversation(messages.conversation_id)
        )
      )
    )
    or messages.user_id = auth.uid()
  );

drop policy if exists "moderador elimina mensajes" on public.messages;

-- Denuncias: el admin las ve, pero las resuelve solo por RPC.
drop policy if exists "denuncias propias" on public.content_reports;
create policy "denuncias propias" on public.content_reports for select
  using (
    content_reports.reporter_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "moderar denuncias" on public.content_reports;

-- Bloqueos: solo el propio usuario. El admin no necesita leer bloqueos ajenos.
drop policy if exists "bloqueos propios" on public.user_blocks;
create policy "bloqueos propios" on public.user_blocks for select
  using (user_blocks.blocker_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 12. Storage: fotos de reportes privadas y moderables
-- ---------------------------------------------------------------------------
update storage.buckets set public = false where id = 'report-images';

drop policy if exists "ver fotos de reportes" on storage.objects;
drop policy if exists "ver fotos de reportes visibles" on storage.objects;
create policy "ver fotos de reportes visibles" on storage.objects for select
  using (
    bucket_id = 'report-images'
    and exists (
      select 1
      from public.report_images ri
      join public.reports r on r.id = ri.report_id
      where ri.storage_path = name
        and (
          ri.uploaded_by = auth.uid()
          or public.is_admin()
          or (ri.moderation_status = 'visible' and r.is_hidden = false)
        )
    )
  );

-- ---------------------------------------------------------------------------
-- 13. Permisos de ejecución: RPC solo para sesiones autenticadas
-- ---------------------------------------------------------------------------
grant select on public.user_moderation, public.app_settings, public.admin_audit_log
  to authenticated;

-- Auditoría, motivos de suspensión y configuración son de solo lectura para
-- los clientes; únicamente las RPC SECURITY DEFINER pueden escribir en ellas.
revoke insert, update, delete on public.user_moderation, public.app_settings,
  public.admin_audit_log from anon, authenticated;

-- Las RPC administrativas se retiran a todos los roles y se conceden solo a
-- sesiones autenticadas; cada función vuelve a validar is_admin().
revoke all on function public.log_admin_action(text, text, text, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.admin_set_user_suspension(uuid, boolean, text)
  from public, anon, authenticated;
revoke all on function public.admin_set_report_visibility(uuid, boolean, text)
  from public, anon, authenticated;
revoke all on function public.admin_resolve_content_report(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.admin_set_image_moderation(uuid, boolean, text)
  from public, anon, authenticated;
revoke all on function public.admin_delete_public_message(uuid, text)
  from public, anon, authenticated;
revoke all on function public.admin_update_station(uuid, text, text, text, boolean)
  from public, anon, authenticated;
revoke all on function public.admin_update_setting(text, jsonb, text)
  from public, anon, authenticated;

grant execute on function public.admin_set_user_suspension(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_report_visibility(uuid, boolean, text) to authenticated;
grant execute on function public.admin_resolve_content_report(uuid, text, text) to authenticated;
grant execute on function public.admin_set_image_moderation(uuid, boolean, text) to authenticated;
grant execute on function public.admin_delete_public_message(uuid, text) to authenticated;
grant execute on function public.admin_update_station(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.admin_update_setting(text, jsonb, text) to authenticated;

-- Funciones internas y de trigger: sin EXECUTE para clientes. Las funciones que
-- participan en políticas RLS conservan su permiso (is_admin, is_suspended,
-- current_user_role, can_access_conversation y can_read_message_image), porque
-- la expresión de la política se evalúa con el rol que consulta.
revoke all on function public.is_primary_admin_profile(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.prevent_self_confirmation() from public, anon, authenticated;
revoke all on function public.calculate_db_reliability(uuid) from public, anon, authenticated;
revoke all on function public.recompute_report_stats() from public, anon, authenticated;
revoke all on function public.refresh_report_scores() from public, anon, authenticated;
revoke all on function public.enforce_rate_limit() from public, anon, authenticated;
revoke all on function public.notify_report_created() from public, anon, authenticated;
revoke all on function public.notify_private_message() from public, anon, authenticated;
revoke all on function public.notify_conversation_request() from public, anon, authenticated;
revoke all on function public.protect_profile_privileged_fields() from public, anon, authenticated;
revoke all on function public.protect_conversation_membership() from public, anon, authenticated;
revoke all on function public.decrement_reports_count() from public, anon, authenticated;
revoke all on function public.enforce_single_admin() from public, anon, authenticated;
revoke all on function public.protect_primary_admin_fields() from public, anon, authenticated;
revoke all on function public.protect_primary_admin_delete() from public, anon, authenticated;
revoke all on function public.prevent_self_role_change() from public, anon, authenticated;
revoke all on function public.prevent_duplicate_reports() from public, anon, authenticated;
revoke all on function public.prevent_duplicate_content_reports() from public, anon, authenticated;

-- Permisos mínimos que sí necesitan las políticas RLS de las sesiones.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_suspended() to anon, authenticated;
grant execute on function public.current_user_role() to anon, authenticated;
grant execute on function public.can_access_conversation(uuid) to authenticated;
grant execute on function public.can_read_message_image(text) to authenticated;

-- Compatibilidad con el rol heredado 'moderator': la función se mantiene para
-- no romper código antiguo, pero equivale a is_admin(), de modo que un valor
-- 'moderator' conservado en la base no concede ningún privilegio.
create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin();
$$;

grant execute on function public.is_moderator() to anon, authenticated;

commit;

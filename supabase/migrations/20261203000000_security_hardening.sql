-- FASE 6 · Endurecimiento de seguridad
-- Corrige hallazgos de la revisión de RLS:
--   1. Un miembro pendiente podía aceptarse a sí mismo y mover su membresía
--      a otra conversación privada.
--   2. El perfil permitía alterar reputación/contadores y un moderador no
--      podía actualizar su propio perfil.
--   3. Las imágenes de reportes podían asociarse a reportes ajenos.
--   4. Un cliente podía insertar reportes ocultos, contadores inflados o
--      fechas futuras para mantener un reporte vigente artificialmente.
--   5. Tras un bloqueo, la conversación privada seguía siendo legible.
-- No borra tablas, columnas ni datos existentes.

-- Perfil: conservar el rol actual y bloquear campos privilegiados ------------
drop policy if exists "perfil propio" on public.profiles;
create policy "perfil propio" on public.profiles for update
  using (id = auth.uid() and not public.is_suspended())
  with check (
    id = auth.uid()
    and role = public.current_user_role()
    and is_suspended = false
  );

create or replace function public.protect_profile_privileged_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- service_role y procesos internos sin usuario autenticado
  if auth.uid() is null then
    return new;
  end if;

  -- Los contadores internos se actualizan desde otro trigger (profundidad 2).
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.is_suspended is distinct from old.is_suspended
     or new.reputation is distinct from old.reputation
     or new.reports_count is distinct from old.reports_count then
    raise exception 'No tienes permiso para modificar campos protegidos del perfil.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_privileged on public.profiles;
create trigger profiles_protect_privileged before update on public.profiles
  for each row execute function public.protect_profile_privileged_fields();

-- Reportes: solo valores iniciales permitidos y fecha del servidor -----------
drop policy if exists "usuario publica reportes" on public.reports;
create policy "usuario publica reportes" on public.reports for insert
  with check (
    auth.uid() is not null
    and user_id = auth.uid()
    and not public.is_suspended()
    and is_hidden = false
    and hidden_by is null
    and confirmations_count = 0
    and contradictions_count = 0
    and reliability_score = 60
  );

create or replace function public.force_created_at()
returns trigger language plpgsql as $$
begin
  new.created_at = now();
  return new;
end;
$$;

drop trigger if exists reports_force_created_at on public.reports;
create trigger reports_force_created_at before insert on public.reports
  for each row execute function public.force_created_at();

-- Imágenes de reportes: solo el autor y dentro de su propia carpeta -----------
drop policy if exists "usuario sube imagen" on public.report_images;
create policy "usuario sube imagen" on public.report_images for insert
  with check (
    auth.uid() is not null
    and uploaded_by = auth.uid()
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and exists (
      select 1 from public.reports r
      where r.id = report_id and r.user_id = auth.uid()
    )
  );

-- Conversaciones: un bloqueo entre miembros corta el acceso a los mensajes ---
create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    exists (
      select 1
      from public.conversation_members me
      where me.conversation_id = p_conversation_id
        and me.user_id = auth.uid()
        and me.status = 'accepted'
    )
    and not exists (
      select 1
      from public.conversation_members other
      join public.user_blocks b
        on (b.blocker_id = auth.uid() and b.blocked_id = other.user_id)
        or (b.blocked_id = auth.uid() and b.blocker_id = other.user_id)
      where other.conversation_id = p_conversation_id
        and other.status = 'accepted'
        and other.user_id <> auth.uid()
    );
$$;

-- Mensajes: el cliente no puede crear mensajes ya borrados -------------------
drop policy if exists "enviar mensajes" on public.messages;
create policy "enviar mensajes" on public.messages for insert
  with check (
    auth.uid() is not null
    and user_id = auth.uid()
    and not public.is_suspended()
    and is_deleted = false
    and (
      (conversation_id is null and station_chat_id is null)
      or (station_chat_id is not null and conversation_id is null)
      or public.can_access_conversation(conversation_id)
    )
  );

drop trigger if exists messages_force_created_at on public.messages;
create trigger messages_force_created_at before insert on public.messages
  for each row execute function public.force_created_at();

-- Conversaciones privadas: solo el creador invita ---------------------------
drop policy if exists "invitar o solicitar membresia" on public.conversation_members;
drop policy if exists "creador invita miembros" on public.conversation_members;
create policy "creador invita miembros" on public.conversation_members for insert
  with check (
    auth.uid() is not null
    and not public.is_suspended()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.created_by = auth.uid()
    )
    and (
      (user_id = auth.uid() and status = 'accepted' and is_admin = true)
      or (user_id <> auth.uid() and status = 'pending' and is_admin = false)
    )
  );

-- El invitado solo puede aceptar o rechazar su propia solicitud pendiente.
drop policy if exists "aceptar o rechazar invitacion" on public.conversation_members;
create policy "aceptar o rechazar invitacion" on public.conversation_members for update
  using (
    (user_id = auth.uid() and status = 'pending' and not public.is_suspended())
    or public.is_admin()
  )
  with check (
    (user_id = auth.uid() and status in ('accepted', 'declined') and is_admin = false)
    or public.is_admin()
  );

create or replace function public.protect_conversation_membership()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.conversation_id is distinct from old.conversation_id
     or new.user_id is distinct from old.user_id
     or new.is_admin is distinct from old.is_admin then
    raise exception 'No puedes modificar los datos de la membresía.';
  end if;

  if old.status <> 'pending' then
    raise exception 'Esta solicitud ya fue respondida.';
  end if;

  return new;
end;
$$;

drop trigger if exists members_protect_fields on public.conversation_members;
create trigger members_protect_fields before update on public.conversation_members
  for each row execute function public.protect_conversation_membership();

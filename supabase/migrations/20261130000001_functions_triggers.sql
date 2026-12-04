-- FASE 2 · Funciones y disparadores

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Rol del usuario actual. SECURITY DEFINER evita recursión con RLS.
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anonymous');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_user_role() = 'admin';
$$;

create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_user_role() in ('moderator', 'admin');
$$;

create or replace function public.is_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_suspended from public.profiles where id = auth.uid()), false);
$$;

-- Crea el perfil público cuando se registra un usuario en Supabase Auth.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base_name text;
  candidate text;
  attempt integer := 0;
begin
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
      insert into public.profiles (id, username, display_name, avatar_url)
      values (
        new.id,
        candidate,
        coalesce(new.raw_user_meta_data ->> 'full_name', ''),
        new.raw_user_meta_data ->> 'avatar_url'
      );
      exit;
    exception when unique_violation then
      if attempt >= 4 then raise; end if;
    end;
  end loop;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Un usuario no puede confirmar su propio reporte.
create or replace function public.prevent_self_confirmation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  select user_id into owner from public.reports where id = new.report_id;
  if owner = auth.uid() then
    raise exception 'No puedes confirmar tu propio reporte';
  end if;
  return new;
end;
$$;

drop trigger if exists no_self_confirmation on public.report_confirmations;
create trigger no_self_confirmation before insert on public.report_confirmations
  for each row execute function public.prevent_self_confirmation();

-- Confiabilidad calculada en base de datos (misma fórmula que en la app).
create or replace function public.calculate_db_reliability(p_report_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  with stats as (
    select
      r.created_at,
      coalesce(p.reputation, 0) as reputation,
      (select count(*) from public.report_confirmations c where c.report_id = p_report_id and c.vote = 1) as confirms,
      (select count(*) from public.report_confirmations c where c.report_id = p_report_id and c.vote = -1) as contradicts
    from public.reports r
    left join public.profiles p on p.id = r.user_id
    where r.id = p_report_id
  )
  select greatest(0, least(100, round(
    60
    + least(confirms, 20) * 8
    - least(contradicts, 20) * 10
    + greatest(-20, least(20, reputation / 5))
    - least(60, extract(epoch from (now() - created_at)) / 60 * 1.5)
  )::integer)) from stats;
$$;

create or replace function public.recompute_report_stats()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target uuid := coalesce(new.report_id, old.report_id);
begin
  update public.reports r
  set
    confirmations_count = (select count(*) from public.report_confirmations c where c.report_id = target and c.vote = 1),
    contradictions_count = (select count(*) from public.report_confirmations c where c.report_id = target and c.vote = -1),
    reliability_score = public.calculate_db_reliability(target)
  where r.id = target;
  return null;
end;
$$;

drop trigger if exists report_confirmations_stats on public.report_confirmations;
create trigger report_confirmations_stats
  after insert or update or delete on public.report_confirmations
  for each row execute function public.recompute_report_stats();

-- La confianza decayó con el tiempo: se recalcula al consultar si es necesario.
create or replace function public.refresh_report_scores()
returns void language sql security definer set search_path = public as $$
  update public.reports set reliability_score = public.calculate_db_reliability(id)
  where created_at > now() - interval '2 hours';
$$;

-- Límite de frecuencia para publicaciones y mensajes.
create or replace function public.enforce_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recent_count integer;
  max_items integer;
  window_interval interval;
begin
  if tg_table_name = 'reports' then
    max_items := 3;
    window_interval := interval '10 minutes';
  elsif tg_table_name = 'messages' then
    max_items := 20;
    window_interval := interval '1 minute';
  else
    return new;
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

drop trigger if exists reports_rate_limit on public.reports;
create trigger reports_rate_limit before insert on public.reports
  for each row execute function public.enforce_rate_limit();

drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.enforce_rate_limit();

-- Notificaciones de favoritos: alta congestión, mejoría e incidencias.
create or replace function public.notify_report_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  favorite record;
  bucket text := floor(extract(epoch from now()) / 1800)::text;
  previous_level text;
begin
  select congestion_level into previous_level
  from public.reports
  where station_id = new.station_id and created_at < new.created_at and is_hidden = false
  order by created_at desc limit 1;

  for favorite in
    select f.* from public.favorites f
    where f.station_id = new.station_id and f.user_id <> new.user_id
  loop
    if new.congestion_level in ('orange', 'red') and favorite.notify_high then
      insert into public.notifications (user_id, type, title, body, data, dedupe_key)
      values (
        favorite.user_id, 'high_congestion', 'Congestión alta reportada',
        'Una estación que sigues tiene congestión alta.',
        jsonb_build_object('station_id', new.station_id, 'report_id', new.id),
        'high:' || new.station_id || ':' || bucket
      ) on conflict (user_id, dedupe_key) do nothing;
    end if;

    if new.incident_type is not null and new.incident_type <> 'Ninguna' and favorite.notify_incident then
      insert into public.notifications (user_id, type, title, body, data, dedupe_key)
      values (
        favorite.user_id, 'incident', 'Incidencia en el servicio',
        'Se reportó una incidencia en una estación que sigues.',
        jsonb_build_object('station_id', new.station_id, 'report_id', new.id),
        'incident:' || new.station_id || ':' || bucket
      ) on conflict (user_id, dedupe_key) do nothing;
    end if;

    if previous_level in ('orange', 'red') and new.congestion_level in ('green', 'yellow') and favorite.notify_improvement then
      insert into public.notifications (user_id, type, title, body, data, dedupe_key)
      values (
        favorite.user_id, 'improvement', 'La congestión disminuyó',
        'Una estación que sigues presenta menos congestión.',
        jsonb_build_object('station_id', new.station_id, 'report_id', new.id),
        'improved:' || new.station_id || ':' || bucket
      ) on conflict (user_id, dedupe_key) do nothing;
    end if;

    if favorite.notify_new_report then
      insert into public.notifications (user_id, type, title, body, data, dedupe_key)
      values (
        favorite.user_id, 'new_report', 'Nuevo reporte',
        'Hay un nuevo reporte en una estación que sigues.',
        jsonb_build_object('station_id', new.station_id, 'report_id', new.id),
        'report:' || new.id
      ) on conflict (user_id, dedupe_key) do nothing;
    end if;
  end loop;

  update public.profiles set reports_count = reports_count + 1 where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists reports_notify on public.reports;
create trigger reports_notify after insert on public.reports
  for each row execute function public.notify_report_created();

-- Acceso a conversaciones privadas: solo miembros aceptados y sin bloqueo.
create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.conversation_members m
    where m.conversation_id = p_conversation_id
      and m.user_id = auth.uid()
      and m.status = 'accepted'
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
           or (b.blocked_id = auth.uid() and b.blocker_id = m.user_id)
      )
  );
$$;

create or replace function public.can_read_message_image(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  with parts as (
    select string_to_array(p_path, '/') as segments
  )
  select
    case
      when segments[2] = 'general' then auth.uid() is not null
      when segments[2] = 'stations' then auth.uid() is not null
      when segments[2] = 'conversations' and segments[3] ~ '^[0-9a-fA-F-]{36}$' then
        public.can_access_conversation(segments[3]::uuid)
      else false
    end
  from parts;
$$;

-- Aviso de mensaje privado a los miembros que ya aceptaron la conversación.
create or replace function public.notify_private_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recipient record;
begin
  if new.conversation_id is null then return new; end if;

  for recipient in
    select m.user_id
    from public.conversation_members m
    where m.conversation_id = new.conversation_id
      and m.status = 'accepted'
      and m.user_id <> new.user_id
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = m.user_id and b.blocked_id = new.user_id)
           or (b.blocked_id = m.user_id and b.blocker_id = new.user_id)
      )
  loop
    insert into public.notifications (user_id, type, title, body, data, dedupe_key)
    values (
      recipient.user_id, 'private_message', 'Nuevo mensaje privado',
      'Tienes un mensaje nuevo en una conversación.',
      jsonb_build_object('conversation_id', new.conversation_id, 'message_id', new.id),
      'message:' || new.id || ':' || recipient.user_id
    ) on conflict (user_id, dedupe_key) do nothing;
  end loop;

  update public.conversations set last_message_at = now() where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_notify_private on public.messages;
create trigger messages_notify_private after insert on public.messages
  for each row execute function public.notify_private_message();

-- Aviso cuando alguien solicita iniciar una conversación privada.
create or replace function public.notify_conversation_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' and new.user_id <> auth.uid() then
    insert into public.notifications (user_id, type, title, body, data, dedupe_key)
    values (
      new.user_id, 'conversation_request', 'Solicitud de mensajería',
      'Alguien quiere iniciar una conversación contigo.',
      jsonb_build_object('conversation_id', new.conversation_id, 'requester_id', auth.uid()),
      'request:' || new.conversation_id || ':' || new.user_id
    ) on conflict (user_id, dedupe_key) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists members_notify_request on public.conversation_members;
create trigger members_notify_request after insert on public.conversation_members
  for each row execute function public.notify_conversation_request();

grant execute on function public.current_user_role() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_moderator() to anon, authenticated;
grant execute on function public.is_suspended() to anon, authenticated;
grant execute on function public.can_access_conversation(uuid) to authenticated;
grant execute on function public.can_read_message_image(text) to authenticated;
grant execute on function public.refresh_report_scores() to authenticated;

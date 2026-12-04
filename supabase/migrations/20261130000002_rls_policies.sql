-- FASE 2 · Row Level Security
-- Principio: consulta pública sin sesión; escritura solo con sesión verificada;
-- las operaciones administrativas exigen rol en servidor + política RLS.

alter table public.profiles enable row level security;
alter table public.stations enable row level security;
alter table public.reports enable row level security;
alter table public.report_confirmations enable row level security;
alter table public.report_images enable row level security;
alter table public.station_chats enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.favorites enable row level security;
alter table public.user_blocks enable row level security;
alter table public.content_reports enable row level security;

-- Perfiles ------------------------------------------------------------------
drop policy if exists "perfiles publicos" on public.profiles;
create policy "perfiles publicos" on public.profiles for select using (true);

drop policy if exists "perfil propio" on public.profiles;
create policy "perfil propio" on public.profiles for update
  using (id = auth.uid() and not public.is_suspended())
  with check (id = auth.uid() and role = 'user' and is_suspended = false);

drop policy if exists "admin gestiona perfiles" on public.profiles;
create policy "admin gestiona perfiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- Estaciones ----------------------------------------------------------------
drop policy if exists "estaciones publicas" on public.stations;
create policy "estaciones publicas" on public.stations for select using (true);

drop policy if exists "admin gestiona estaciones" on public.stations;
create policy "admin gestiona estaciones" on public.stations for all using (public.is_admin()) with check (public.is_admin());

-- Reportes ------------------------------------------------------------------
drop policy if exists "reportes visibles" on public.reports;
create policy "reportes visibles" on public.reports for select
  using (not is_hidden or user_id = auth.uid() or public.is_moderator());

drop policy if exists "usuario publica reportes" on public.reports;
create policy "usuario publica reportes" on public.reports for insert
  with check (auth.uid() is not null and user_id = auth.uid() and not public.is_suspended());

drop policy if exists "usuario elimina su reporte reciente" on public.reports;
create policy "usuario elimina su reporte reciente" on public.reports for delete
  using (user_id = auth.uid() and created_at > now() - interval '10 minutes');

drop policy if exists "moderador oculta reportes" on public.reports;
create policy "moderador oculta reportes" on public.reports for update
  using (public.is_moderator()) with check (public.is_moderator());

-- Confirmaciones ------------------------------------------------------------
drop policy if exists "confirmaciones publicas" on public.report_confirmations;
create policy "confirmaciones publicas" on public.report_confirmations for select using (true);

drop policy if exists "usuario confirma" on public.report_confirmations;
create policy "usuario confirma" on public.report_confirmations for insert
  with check (auth.uid() is not null and user_id = auth.uid() and not public.is_suspended());

drop policy if exists "usuario retira confirmacion" on public.report_confirmations;
create policy "usuario retira confirmacion" on public.report_confirmations for delete
  using (user_id = auth.uid());

-- Imágenes de reportes ------------------------------------------------------
drop policy if exists "imagenes visibles" on public.report_images;
create policy "imagenes visibles" on public.report_images for select
  using (moderation_status = 'visible' or uploaded_by = auth.uid() or public.is_moderator());

drop policy if exists "usuario sube imagen" on public.report_images;
create policy "usuario sube imagen" on public.report_images for insert
  with check (auth.uid() is not null and uploaded_by = auth.uid());

drop policy if exists "usuario elimina su imagen" on public.report_images;
create policy "usuario elimina su imagen" on public.report_images for delete
  using (uploaded_by = auth.uid() or public.is_moderator());

-- Chat por estación ---------------------------------------------------------
drop policy if exists "chats de estacion publicos" on public.station_chats;
create policy "chats de estacion publicos" on public.station_chats for select using (true);

drop policy if exists "admin gestiona chats" on public.station_chats;
create policy "admin gestiona chats" on public.station_chats for all using (public.is_admin()) with check (public.is_admin());

-- Conversaciones privadas ---------------------------------------------------
drop policy if exists "conversaciones de miembros" on public.conversations;
create policy "conversaciones de miembros" on public.conversations for select
  using (
    created_by = auth.uid()
    or exists (select 1 from public.conversation_members m where m.conversation_id = id and m.user_id = auth.uid())
    or public.is_admin()
  );

drop policy if exists "crear conversacion" on public.conversations;
create policy "crear conversacion" on public.conversations for insert
  with check (auth.uid() is not null and created_by = auth.uid() and not public.is_suspended());

drop policy if exists "actualizar conversacion" on public.conversations;
create policy "actualizar conversacion" on public.conversations for update
  using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());

drop policy if exists "miembros visibles" on public.conversation_members;
create policy "miembros visibles" on public.conversation_members for select
  using (user_id = auth.uid() or public.can_access_conversation(conversation_id) or public.is_admin());

drop policy if exists "invitar o solicitar membresia" on public.conversation_members;
create policy "invitar o solicitar membresia" on public.conversation_members for insert
  with check (
    (user_id = auth.uid() and status = 'pending')
    or (
      status in ('accepted', 'pending')
      and exists (select 1 from public.conversations c where c.id = conversation_id and c.created_by = auth.uid())
    )
  );

drop policy if exists "aceptar o rechazar invitacion" on public.conversation_members;
create policy "aceptar o rechazar invitacion" on public.conversation_members for update
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "salir de conversacion" on public.conversation_members;
create policy "salir de conversacion" on public.conversation_members for delete
  using (user_id = auth.uid() or public.is_admin());

-- Mensajes ------------------------------------------------------------------
drop policy if exists "mensajes autorizados" on public.messages;
create policy "mensajes autorizados" on public.messages for select
  using (
    (not is_deleted and (
      (conversation_id is null and station_chat_id is null and auth.uid() is not null)
      or (station_chat_id is not null and auth.uid() is not null)
      or public.can_access_conversation(conversation_id)
    ))
    or user_id = auth.uid()
    or public.is_moderator()
  );

drop policy if exists "enviar mensajes" on public.messages;
create policy "enviar mensajes" on public.messages for insert
  with check (
    auth.uid() is not null
    and user_id = auth.uid()
    and not public.is_suspended()
    and (
      (conversation_id is null and station_chat_id is null)
      or (station_chat_id is not null and conversation_id is null)
      or public.can_access_conversation(conversation_id)
    )
  );

drop policy if exists "borrado logico propio" on public.messages;
create policy "borrado logico propio" on public.messages for update
  using (user_id = auth.uid() and not public.is_suspended())
  with check (user_id = auth.uid() and is_deleted = true);

drop policy if exists "moderador elimina mensajes" on public.messages;
create policy "moderador elimina mensajes" on public.messages for delete
  using (public.is_moderator());

-- Notificaciones ------------------------------------------------------------
drop policy if exists "notificaciones propias" on public.notifications;
create policy "notificaciones propias" on public.notifications for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Favoritos -----------------------------------------------------------------
drop policy if exists "favoritos propios" on public.favorites;
create policy "favoritos propios" on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Bloqueos ------------------------------------------------------------------
drop policy if exists "bloqueos propios" on public.user_blocks;
create policy "bloqueos propios" on public.user_blocks for select
  using (blocker_id = auth.uid() or public.is_admin());

drop policy if exists "crear bloqueo" on public.user_blocks;
create policy "crear bloqueo" on public.user_blocks for insert
  with check (blocker_id = auth.uid());

drop policy if exists "quitar bloqueo" on public.user_blocks;
create policy "quitar bloqueo" on public.user_blocks for delete
  using (blocker_id = auth.uid());

-- Denuncias -----------------------------------------------------------------
drop policy if exists "denuncias propias" on public.content_reports;
create policy "denuncias propias" on public.content_reports for select
  using (reporter_id = auth.uid() or public.is_moderator());

drop policy if exists "crear denuncia" on public.content_reports;
create policy "crear denuncia" on public.content_reports for insert
  with check (auth.uid() is not null and reporter_id = auth.uid());

drop policy if exists "moderar denuncias" on public.content_reports;
create policy "moderar denuncias" on public.content_reports for update
  using (public.is_moderator()) with check (public.is_moderator());

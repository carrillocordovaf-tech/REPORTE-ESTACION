-- FASE 2 · Almacenamiento seguro y Realtime selectivo

-- Buckets -------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('report-images', 'report-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('message-images', 'message-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- report-images: lectura pública, escritura solo en carpeta del usuario -----
drop policy if exists "ver fotos de reportes" on storage.objects;
create policy "ver fotos de reportes" on storage.objects for select
  using (bucket_id = 'report-images');

drop policy if exists "subir fotos de reportes" on storage.objects;
create policy "subir fotos de reportes" on storage.objects for insert
  with check (
    bucket_id = 'report-images'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_suspended()
  );

drop policy if exists "borrar fotos propias" on storage.objects;
create policy "borrar fotos propias" on storage.objects for delete
  using (bucket_id = 'report-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- avatars: lectura pública, escritura solo sobre el propio avatar -----------
drop policy if exists "ver avatares" on storage.objects;
create policy "ver avatares" on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "subir avatar propio" on storage.objects;
create policy "subir avatar propio" on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "actualizar avatar propio" on storage.objects;
create policy "actualizar avatar propio" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "borrar avatar propio" on storage.objects;
create policy "borrar avatar propio" on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- message-images: bucket privado, acceso según conversación ------------------
drop policy if exists "ver fotos de mensajes autorizados" on storage.objects;
create policy "ver fotos de mensajes autorizados" on storage.objects for select
  using (bucket_id = 'message-images' and public.can_read_message_image(name));

drop policy if exists "subir fotos de mensajes" on storage.objects;
create policy "subir fotos de mensajes" on storage.objects for insert
  with check (
    bucket_id = 'message-images'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_suspended()
  );

drop policy if exists "borrar fotos de mensajes propias" on storage.objects;
create policy "borrar fotos de mensajes propias" on storage.objects for delete
  using (bucket_id = 'message-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- Permisos SQL explícitos ---------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on
  public.profiles, public.stations, public.reports, public.report_confirmations,
  public.report_images, public.station_chats, public.conversations,
  public.conversation_members, public.messages
to anon, authenticated;

grant select, insert, update, delete on
  public.profiles, public.reports, public.report_confirmations, public.report_images,
  public.station_chats, public.conversations, public.conversation_members,
  public.messages, public.notifications, public.favorites, public.user_blocks,
  public.content_reports
to authenticated;

grant select, insert, update, delete on public.stations to authenticated;

-- Realtime únicamente en tablas necesarias ----------------------------------
do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'reports', 'report_confirmations', 'report_images', 'messages', 'notifications'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = target_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', target_table);
    end if;
  end loop;
end $$;

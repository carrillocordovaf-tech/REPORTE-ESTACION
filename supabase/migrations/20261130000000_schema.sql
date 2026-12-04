-- FASE 2 · Esquema base de Reporte Estación
-- Ejecutar en el SQL Editor de Supabase o con `supabase db push`.
-- No contiene datos de pasajeros ficticios.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Perfiles públicos (el correo permanece solo en auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_-]{3,20}$'),
  display_name text not null default '',
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  is_suspended boolean not null default false,
  reputation integer not null default 0 check (reputation between -100 and 1000),
  reports_count integer not null default 0,
  notification_prefs jsonb not null default '{
    "high_congestion": true,
    "improvement": true,
    "incident": true,
    "new_report": false,
    "private_message": true
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catálogo de estaciones (26 estaciones operativas de la Línea 1)
-- ---------------------------------------------------------------------------
create table if not exists public.stations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null unique,
  order_index integer not null unique check (order_index between 1 and 100),
  district text not null default '',
  address text not null default '',
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  line text not null default 'L1',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Reportes de congestión
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  congestion_level text not null check (congestion_level in ('green', 'yellow', 'orange', 'red')),
  people_count integer not null default 0 check (people_count between 0 and 5000),
  queue_length_m integer not null default 0 check (queue_length_m between 0 and 3000),
  wait_minutes text not null check (wait_minutes in ('lt5', '5-15', '15-30', '30-60', 'gt60')),
  direction text not null check (direction in ('north', 'south')),
  incident_type text check (char_length(incident_type) <= 80),
  comment text check (char_length(comment) <= 500),
  confirmations_count integer not null default 0 check (confirmations_count >= 0),
  contradictions_count integer not null default 0 check (contradictions_count >= 0),
  reliability_score integer not null default 60 check (reliability_score between 0 and 100),
  is_hidden boolean not null default false,
  hidden_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists reports_station_created_idx
  on public.reports (station_id, created_at desc) where is_hidden = false;
create index if not exists reports_user_created_idx
  on public.reports (user_id, created_at desc);
create index if not exists reports_created_idx on public.reports (created_at desc);

create table if not exists public.report_confirmations (
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

create index if not exists report_confirmations_user_idx on public.report_confirmations (user_id);

create table if not exists public.report_images (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  storage_path text not null unique,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  moderation_status text not null default 'visible' check (moderation_status in ('visible', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists report_images_report_idx on public.report_images (report_id);

-- ---------------------------------------------------------------------------
-- Mensajería: chat general por estación + conversaciones privadas
-- ---------------------------------------------------------------------------
create table if not exists public.station_chats (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null unique references public.stations(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id, status);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  station_chat_id uuid references public.station_chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.messages(id) on delete set null,
  body text check (char_length(body) between 1 and 2000),
  image_path text,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  check (
    (conversation_id is not null and station_chat_id is null) or
    (conversation_id is null and station_chat_id is not null) or
    (conversation_id is null and station_chat_id is null)
  ),
  check (body is not null or image_path is not null)
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc) where is_deleted = false;
create index if not exists messages_station_created_idx
  on public.messages (station_chat_id, created_at desc) where is_deleted = false;
create index if not exists messages_general_created_idx
  on public.messages (created_at desc)
  where is_deleted = false and conversation_id is null and station_chat_id is null;
create index if not exists messages_parent_idx on public.messages (parent_id);
create index if not exists messages_user_created_idx on public.messages (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notificaciones, favoritos, bloqueos y denuncias
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in (
    'high_congestion', 'improvement', 'incident', 'new_report',
    'private_message', 'conversation_request', 'moderation'
  )),
  title text not null check (char_length(title) <= 120),
  body text not null check (char_length(body) <= 300),
  data jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  station_id uuid not null references public.stations(id) on delete cascade,
  notify_high boolean not null default true,
  notify_improvement boolean not null default true,
  notify_incident boolean not null default true,
  notify_new_report boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, station_id)
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  report_id uuid references public.reports(id) on delete cascade,
  report_image_id uuid references public.report_images(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (message_id is not null)::int + (report_id is not null)::int + (report_image_id is not null)::int = 1
  )
);

create index if not exists content_reports_status_idx
  on public.content_reports (status, created_at desc);

comment on table public.reports is
  'Reportes de pasajeros. La congestión mostrada se calcula solo con reportes recientes y no es información oficial.';
comment on column public.reports.wait_minutes is
  'Estimación del pasajero. No representa un tiempo oficial del operador.';

-- Kyro Feature Expansion migration
-- New enums, oauth_connections, extended reminders, push_subscriptions,
-- notification_preferences, plus calendar_events/schedule_items sync columns.
-- Idempotent: safe to run more than once.

-- ============================================================
-- Enums
-- ============================================================
do $$ begin
  create type oauth_provider as enum ('google_calendar', 'notion', 'todoist', 'trello');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_channel as enum ('email', 'push');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_trigger as enum ('reminder', 'plan_ready', 'deadline', 'daily_digest');
exception when duplicate_object then null; end $$;

do $$ begin
  create type integration_source as enum ('manual', 'google_calendar', 'notion', 'todoist', 'trello');
exception when duplicate_object then null; end $$;

-- ============================================================
-- Shared updated_at trigger function (safe to replace)
-- ============================================================
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ============================================================
-- oauth_connections
-- ============================================================
create table if not exists oauth_connections (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  provider        oauth_provider not null,
  -- AES-256-GCM ciphertext (iv:tag:ciphertext, hex). Encrypt/decrypt in Backend/src/lib/crypto.ts.
  access_token    text,
  refresh_token   text,
  expires_at      timestamptz,
  scope           text,
  needs_reauth    boolean default false,
  last_sync_at    timestamptz,
  last_sync_error text,
  -- Per-provider metadata shape validated at runtime by Zod:
  --   google_calendar: { calendarId, syncToken? }
  --   notion:          { workspaceId, botId }
  --   todoist:         { userId }
  --   trello:          { memberId, boardIds }
  metadata        jsonb,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now(),
  unique(user_id, provider)
);

drop trigger if exists set_oauth_connections_updated_at on oauth_connections;
create trigger set_oauth_connections_updated_at
  before update on oauth_connections
  for each row execute function set_updated_at();

alter table oauth_connections enable row level security;
drop policy if exists "Users manage own oauth_connections" on oauth_connections;
create policy "Users manage own oauth_connections"
  on oauth_connections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- reminders: integration fields
-- ============================================================
alter table reminders add column if not exists integration_source integration_source;
alter table reminders add column if not exists external_id text;

do $$ begin
  alter table reminders
    add constraint reminders_integration_unique
      unique(user_id, integration_source, external_id);
exception when duplicate_object then null; end $$;

-- ============================================================
-- calendar_events + schedule_items: Google Calendar sync columns
-- ============================================================
alter table calendar_events add column if not exists external_id text;

do $$ begin
  alter table calendar_events
    add constraint calendar_events_external_unique
      unique(user_id, external_id);
exception when duplicate_object then null; end $$;

alter table schedule_items add column if not exists google_event_id text;

-- ============================================================
-- push_subscriptions
-- ============================================================
create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz default now()
);

alter table push_subscriptions enable row level security;
drop policy if exists "Users manage own push_subscriptions" on push_subscriptions;
create policy "Users manage own push_subscriptions"
  on push_subscriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- notification_preferences
-- ============================================================
create table if not exists notification_preferences (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  channel      notification_channel not null,
  trigger_type notification_trigger not null,
  enabled      boolean default true,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now(),
  unique(user_id, channel, trigger_type)
);

drop trigger if exists set_notification_preferences_updated_at on notification_preferences;
create trigger set_notification_preferences_updated_at
  before update on notification_preferences
  for each row execute function set_updated_at();

alter table notification_preferences enable row level security;
drop policy if exists "Users manage own notification_preferences" on notification_preferences;
create policy "Users manage own notification_preferences"
  on notification_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

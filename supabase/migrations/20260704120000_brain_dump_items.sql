-- Brain dump items: multi-thought classification + routing
-- Idempotent: safe to run more than once.

do $$ begin
  create type brain_dump_classification_status as enum ('pending', 'completed', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type brain_dump_action_status as enum (
    'pending',
    'auto_applied',
    'confirmed',
    'dismissed',
    'failed'
  );
exception when duplicate_object then null; end $$;

alter table brain_dumps
  add column if not exists classification_status brain_dump_classification_status
    default 'pending';

alter table brain_dumps
  add column if not exists classification_error text;

-- Backfill legacy rows that already have a classification.
update brain_dumps
set classification_status = 'completed'
where classified_as is not null
  and classification_status = 'pending';

alter table profiles
  add column if not exists inbox_goal_id uuid references goals(id) on delete set null;

create table if not exists brain_dump_items (
  id                  uuid primary key default gen_random_uuid(),
  brain_dump_id       uuid not null references brain_dumps(id) on delete cascade,
  user_id             uuid not null references profiles(id) on delete cascade,
  content             text not null,
  classification      brain_dump_classification not null,
  reasoning           text,
  suggested_title     text,
  suggest_reminder_at timestamptz,
  suggested_goal_id   uuid references goals(id) on delete set null,
  action_status       brain_dump_action_status not null default 'pending',
  linked_entity_id    uuid,
  linked_entity_type  linked_entity_type,
  sort_order          int not null default 0,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

create index if not exists brain_dump_items_dump_id_idx
  on brain_dump_items (brain_dump_id, sort_order);

create index if not exists brain_dump_items_user_status_idx
  on brain_dump_items (user_id, action_status);

drop trigger if exists set_brain_dump_items_updated_at on brain_dump_items;
create trigger set_brain_dump_items_updated_at
  before update on brain_dump_items
  for each row execute function set_updated_at();

alter table brain_dump_items enable row level security;
drop policy if exists "Users manage own brain_dump_items" on brain_dump_items;
create policy "Users manage own brain_dump_items"
  on brain_dump_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

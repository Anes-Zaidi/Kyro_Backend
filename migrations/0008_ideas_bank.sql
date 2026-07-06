-- Ideas bank + brain_dump idea classification
-- Idempotent: safe to run more than once.

do $$ begin
  alter type brain_dump_classification add value 'idea';
exception when duplicate_object then null; end $$;

do $$ begin
  alter type linked_entity_type add value 'idea';
exception when duplicate_object then null; end $$;

do $$ begin
  create type idea_status as enum ('saved', 'exploring', 'archived', 'promoted');
exception when duplicate_object then null; end $$;

do $$ begin
  create type idea_source as enum ('manual', 'brain_dump');
exception when duplicate_object then null; end $$;

create table if not exists ideas (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid not null references profiles(id) on delete cascade,
  title                     text not null,
  description               text,
  status                    idea_status not null default 'saved',
  source                    idea_source not null default 'manual',
  source_brain_dump_item_id uuid references brain_dump_items(id) on delete set null,
  life_area_id              uuid references life_areas(id) on delete set null,
  promoted_goal_id          uuid references goals(id) on delete set null,
  created_at                timestamptz default now(),
  updated_at                timestamptz default now()
);

create index if not exists ideas_user_status_created_idx
  on ideas (user_id, status, created_at desc);

drop trigger if exists set_ideas_updated_at on ideas;
create trigger set_ideas_updated_at
  before update on ideas
  for each row execute function set_updated_at();

alter table ideas enable row level security;
drop policy if exists "Users manage own ideas" on ideas;
create policy "Users manage own ideas"
  on ideas for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

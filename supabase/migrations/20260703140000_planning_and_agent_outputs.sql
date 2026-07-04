-- Planning preferences, agent output cache, notification/planning trigger extensions
do $$ begin create type planning_horizon as enum ('daily', 'weekly'); exception when duplicate_object then null; end $$;
do $$ begin create type agent_output_slot as enum ('morning', 'evening', 'night'); exception when duplicate_object then null; end $$;
do $$ begin alter type notification_trigger add value 'evening_reflection'; exception when duplicate_object then null; end $$;
do $$ begin alter type planning_trigger add value 'preference_change'; exception when duplicate_object then null; end $$;
do $$ begin alter type planning_trigger add value 'scheduled_nightly'; exception when duplicate_object then null; end $$;
do $$ begin alter type planning_trigger add value 'scheduled_weekly'; exception when duplicate_object then null; end $$;
alter table profiles add column if not exists planning_mode planning_horizon not null default 'daily', add column if not exists weekly_plan_day smallint;
do $$ begin alter table profiles add constraint profiles_weekly_plan_day_range check (weekly_plan_day is null or (weekly_plan_day >= 0 and weekly_plan_day <= 6)); exception when duplicate_object then null; end $$;
create table if not exists daily_agent_outputs (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, local_date date not null, slot agent_output_slot not null, payload jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, local_date, slot));
create index if not exists daily_agent_outputs_user_date_idx on daily_agent_outputs (user_id, local_date desc);
drop trigger if exists set_daily_agent_outputs_updated_at on daily_agent_outputs;
create trigger set_daily_agent_outputs_updated_at before update on daily_agent_outputs for each row execute function set_updated_at();
alter table daily_agent_outputs enable row level security;
drop policy if exists "Users read own daily_agent_outputs" on daily_agent_outputs;
create policy "Users read own daily_agent_outputs" on daily_agent_outputs for select using (auth.uid() = user_id);

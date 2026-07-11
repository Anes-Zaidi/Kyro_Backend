-- Mirror of supabase/migrations/20260711140000_planning_biweekly_weekly_default.sql

do $$ begin
  alter type planning_horizon add value 'biweekly';
exception
  when duplicate_object then null;
end $$;

do $$ begin
  alter type planning_trigger add value 'scheduled_biweekly';
exception
  when duplicate_object then null;
end $$;

alter table profiles
  alter column planning_mode set default 'weekly';

update profiles
set planning_mode = 'weekly'
where planning_mode = 'daily';

update profiles
set weekly_plan_day = 0
where weekly_plan_day is null
  and planning_mode = 'weekly';

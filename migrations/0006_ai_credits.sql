-- Monthly AI credit allowance tracking on profiles
-- Idempotent: safe to run more than once.

alter table profiles
  add column if not exists ai_credits_used int not null default 0;

alter table profiles
  add column if not exists ai_credits_period text;

comment on column profiles.ai_credits_used is 'LLM credits consumed in the current ai_credits_period';
comment on column profiles.ai_credits_period is 'YYYY-MM period key in the user timezone when credits reset';

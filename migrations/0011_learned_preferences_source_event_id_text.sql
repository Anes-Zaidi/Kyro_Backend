-- Allow synthetic profile sync keys (e.g. "profile:planning_style") and real
-- event UUIDs in the same column. App code uses both; uuid type rejected non-UUIDs.
alter table public.learned_preferences
  alter column source_event_id type text
  using source_event_id::text;

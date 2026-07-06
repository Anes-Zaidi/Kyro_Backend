-- Drop denormalized classification from brain_dumps; brain_dump_items is source of truth.
-- Idempotent: safe to run more than once.

insert into brain_dump_items (
  brain_dump_id,
  user_id,
  content,
  classification,
  reasoning,
  action_status,
  linked_entity_id,
  linked_entity_type,
  sort_order,
  created_at,
  updated_at
)
select
  bd.id,
  bd.user_id,
  bd.raw_content,
  bd.classified_as,
  bd.ai_reasoning,
  case
    when bd.classified_as = 'none' then 'dismissed'::brain_dump_action_status
    when bd.linked_entity_id is not null then 'auto_applied'::brain_dump_action_status
    else 'confirmed'::brain_dump_action_status
  end,
  bd.linked_entity_id,
  bd.linked_entity_type,
  0,
  coalesce(bd.created_at, now()),
  coalesce(bd.updated_at, now())
from brain_dumps bd
where bd.classified_as is not null
  and not exists (
    select 1 from brain_dump_items bdi where bdi.brain_dump_id = bd.id
  );

alter table brain_dumps drop column if exists classified_as;
alter table brain_dumps drop column if exists ai_reasoning;
alter table brain_dumps drop column if exists linked_entity_id;
alter table brain_dumps drop column if exists linked_entity_type;

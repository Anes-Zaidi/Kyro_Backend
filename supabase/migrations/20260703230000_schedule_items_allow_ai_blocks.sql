-- Allow AI-generated schedule blocks (breaks, focus time) without task/calendar links.
-- Requires planning_run_id so standalone rows are clearly from the planner.

ALTER TABLE schedule_items DROP CONSTRAINT IF EXISTS schedule_items_check;

ALTER TABLE schedule_items ADD CONSTRAINT schedule_items_check CHECK (
  end_at > start_at
  AND (
    task_id IS NOT NULL
    OR calendar_event_id IS NOT NULL
    OR planning_run_id IS NOT NULL
  )
);

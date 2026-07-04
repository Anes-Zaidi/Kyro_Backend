export type RawPlanItem = {
  title: string;
  description?: string;
  start_at: string;
  end_at: string;
  priority?: number;
  task_id?: string;
  calendar_event_id?: string;
  ai_reason?: string;
};

export function sanitizePlanItems(
  rawItems: RawPlanItem[],
  validTaskIds: Set<string>,
  planningRunId: string,
  validCalendarEventIds?: Set<string>,
) {
  return rawItems
    .filter((item) => new Date(item.end_at) > new Date(item.start_at))
    .map((item) => {
      const taskId =
        item.task_id && item.task_id.length > 0 && validTaskIds.has(item.task_id)
          ? item.task_id
          : null;
      const calendarEventId =
        item.calendar_event_id &&
        item.calendar_event_id.length > 0 &&
        validCalendarEventIds?.has(item.calendar_event_id)
          ? item.calendar_event_id
          : null;
      return {
        title: item.title,
        description: item.description || null,
        start_at: item.start_at,
        end_at: item.end_at,
        priority: item.priority ?? 3,
        ai_reason: item.ai_reason || null,
        task_id: taskId,
        calendar_event_id: calendarEventId,
        planning_run_id: planningRunId,
        status: "scheduled" as const,
      };
    });
}

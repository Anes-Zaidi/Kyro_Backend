export type FollowUpOption = {
  id: string;
  label: string;
  action: string;
  payload?: Record<string, unknown>;
};

export type FollowUpPrompt = {
  id: string;
  question?: string;
  options: FollowUpOption[];
  allowFreeText: boolean;
  expiresAfterTurns?: number;
};

export type MissedItemPayload = {
  label: string;
  scheduleItemIds?: string[];
  taskId?: string | null;
};

export const FOLLOW_UP_PROMPT_IDS = {
  ALL_DAY_BLOCKS: "all_day_blocks_planning",
  EMPTY_PLAN: "empty_plan_adjust",
  MISSED_ITEM_REMOVE: "missed_item_remove",
  MISSED_ITEM_RESCHEDULE: "missed_item_reschedule",
} as const;

export function findFollowUpAction(
  promptId: string,
  optionId: string,
): string | null {
  const map: Record<string, Record<string, string>> = {
    [FOLLOW_UP_PROMPT_IDS.ALL_DAY_BLOCKS]: {
      yes_convert: "convert_all_day_events",
      keep_all_day: "keep_all_day_events",
    },
    [FOLLOW_UP_PROMPT_IDS.EMPTY_PLAN]: {
      retry: "retry_plan",
      keep: "dismiss_plan",
    },
    [FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_REMOVE]: {
      yes_remove: "missed_item_remove_yes",
      no_keep: "missed_item_remove_no",
    },
    [FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_RESCHEDULE]: {
      yes_reschedule: "missed_item_reschedule_yes",
      no_keep: "missed_item_reschedule_no",
    },
  };
  return map[promptId]?.[optionId] ?? null;
}

export function parseMissedItemPayload(
  payload: Record<string, unknown> | undefined,
): MissedItemPayload | null {
  if (!payload || typeof payload.label !== "string" || !payload.label.trim()) {
    return null;
  }
  const scheduleItemIds = Array.isArray(payload.scheduleItemIds)
    ? payload.scheduleItemIds.filter((id): id is string => typeof id === "string")
    : undefined;
  const taskId =
    typeof payload.taskId === "string"
      ? payload.taskId
      : payload.taskId === null
        ? null
        : undefined;
  return {
    label: payload.label.trim(),
    scheduleItemIds,
    taskId,
  };
}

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

export type MissedItemsBulkPayload = {
  items: MissedItemPayload[];
  deferToTomorrow?: boolean;
  replanRemainder?: boolean;
};

export const FOLLOW_UP_PROMPT_IDS = {
  ALL_DAY_BLOCKS: "all_day_blocks_planning",
  EMPTY_PLAN: "empty_plan_adjust",
  MISSED_ITEM_REMOVE: "missed_item_remove",
  MISSED_ITEM_RESCHEDULE: "missed_item_reschedule",
  MISSED_ITEMS_BULK_REMOVE: "missed_items_bulk_remove",
  REPLAN_REMAINDER: "replan_remainder",
  PLAN_AFTER_UNLOAD: "plan_after_unload",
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
    [FOLLOW_UP_PROMPT_IDS.MISSED_ITEMS_BULK_REMOVE]: {
      yes_remove: "missed_items_bulk_remove_yes",
      no_keep: "missed_items_bulk_remove_no",
    },
    [FOLLOW_UP_PROMPT_IDS.REPLAN_REMAINDER]: {
      yes_replan: "replan_remainder_yes",
      no_keep: "replan_remainder_no",
    },
    [FOLLOW_UP_PROMPT_IDS.PLAN_AFTER_UNLOAD]: {
      yes_plan: "plan_after_unload_yes",
      not_yet: "plan_after_unload_no",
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

export function parseMissedItemsBulkPayload(
  payload: Record<string, unknown> | undefined,
): MissedItemsBulkPayload | null {
  if (!payload || !Array.isArray(payload.items)) return null;
  const items = payload.items
    .map((entry) =>
      typeof entry === "object" && entry !== null
        ? parseMissedItemPayload(entry as Record<string, unknown>)
        : null,
    )
    .filter((item): item is MissedItemPayload => item !== null);
  if (items.length === 0) return null;
  return {
    items,
    deferToTomorrow: payload.deferToTomorrow === true,
    replanRemainder: payload.replanRemainder === true,
  };
}

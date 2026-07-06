import type { Tables } from "../../types/database.types";
import {
  FOLLOW_UP_PROMPT_IDS,
  type FollowUpPrompt,
  type MissedItemPayload,
} from "../../lib/follow-up";
import { formatEventNames } from "../../lib/calendar-planning";

type CalendarEvent = Tables<"calendar_events">;

function missedItemPayload(item: MissedItemPayload): Record<string, unknown> {
  return {
    label: item.label,
    scheduleItemIds: item.scheduleItemIds ?? [],
    taskId: item.taskId ?? null,
  };
}

export function buildMissedItemRemoveFollowUp(
  item: MissedItemPayload,
): FollowUpPrompt {
  const payload = missedItemPayload(item);
  return {
    id: FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_REMOVE,
    question: `Remove ${item.label} from today's plan?`,
    options: [
      {
        id: "yes_remove",
        label: "Yes, remove it",
        action: "missed_item_remove_yes",
        payload,
      },
      {
        id: "no_keep",
        label: "No, keep it",
        action: "missed_item_remove_no",
        payload,
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

export function buildMissedItemRescheduleFollowUp(
  item: MissedItemPayload,
): FollowUpPrompt {
  const payload = missedItemPayload(item);
  return {
    id: FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_RESCHEDULE,
    question: `Plan ${item.label} for another time today?`,
    options: [
      {
        id: "yes_reschedule",
        label: "Yes",
        action: "missed_item_reschedule_yes",
        payload,
      },
      {
        id: "no_keep",
        label: "No, leave as is",
        action: "missed_item_reschedule_no",
        payload,
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

function bulkRemovePayload(
  items: MissedItemPayload[],
  deferToTomorrow: boolean,
  replanRemainder = false,
): Record<string, unknown> {
  return {
    items: items.map((item) => missedItemPayload(item)),
    deferToTomorrow,
    replanRemainder,
  };
}

export function buildMissedItemsBulkRemoveFollowUp(
  items: MissedItemPayload[],
  deferToTomorrow = false,
  replanRemainder = false,
): FollowUpPrompt {
  const count = items.length;
  const deferNote = deferToTomorrow
    ? " They'll come back in tomorrow's plan."
    : "";
  const payload = bulkRemovePayload(items, deferToTomorrow, replanRemainder);
  return {
    id: FOLLOW_UP_PROMPT_IDS.MISSED_ITEMS_BULK_REMOVE,
    question: `Remove ${count} block${count === 1 ? "" : "s"} from today's plan?${deferNote}`,
    options: [
      {
        id: "yes_remove",
        label: "Yes, clear them",
        action: "missed_items_bulk_remove_yes",
        payload,
      },
      {
        id: "no_keep",
        label: "No, keep them",
        action: "missed_items_bulk_remove_no",
        payload,
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

export function buildReplanRemainderFollowUp(): FollowUpPrompt {
  return {
    id: FOLLOW_UP_PROMPT_IDS.REPLAN_REMAINDER,
    question: "Want me to replan the rest of today from now?",
    options: [
      {
        id: "yes_replan",
        label: "Replan rest of today",
        action: "replan_remainder_yes",
      },
      {
        id: "no_keep",
        label: "No, leave as is",
        action: "replan_remainder_no",
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

export function buildAllDayBlockedFollowUp(events: CalendarEvent[]): FollowUpPrompt {
  const names = formatEventNames(events);
  const keepLabel =
    events.length === 1
      ? `No, keep ${events[0].title} all day`
      : "No, keep them all day";

  return {
    id: FOLLOW_UP_PROMPT_IDS.ALL_DAY_BLOCKS,
    options: [
      {
        id: "yes_convert",
        label: "Yes, change it to timed",
        action: "convert_all_day_events",
        payload: { eventIds: events.map((e) => e.id) },
      },
      {
        id: "keep_all_day",
        label: keepLabel,
        action: "keep_all_day_events",
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

export function allDayBlockedReply(events: CalendarEvent[]): string {
  const names = formatEventNames(events);
  const noun = events.length === 1 ? "an all-day event" : "all-day events";
  return `You have ${noun} ${names} today — that blocks me from planning around ${events.length === 1 ? "it" : "them"}. Would you like me to change ${events.length === 1 ? "it" : "them"} to timed events so I can plan your day?`;
}

export function buildEmptyPlanFollowUp(): FollowUpPrompt {
  return {
    id: FOLLOW_UP_PROMPT_IDS.EMPTY_PLAN,
    options: [
      {
        id: "retry",
        label: "Try planning again",
        action: "retry_plan",
      },
      {
        id: "keep",
        label: "Keep today as is",
        action: "dismiss_plan",
      },
    ],
    allowFreeText: true,
    expiresAfterTurns: 1,
  };
}

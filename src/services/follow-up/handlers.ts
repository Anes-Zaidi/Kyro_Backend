import { localDateKey } from "../../lib/dates";
import { errorMessage } from "../../lib/errors";
import { filterAllDayEvents } from "../../lib/calendar-planning";
import {
  parseMissedItemPayload,
  type FollowUpPrompt,
} from "../../lib/follow-up";
import { getProfile } from "../db/profile";
import { getDayEvents } from "../db/calendar";
import {
  cancelScheduleItems,
  getTodaySchedule,
  resolveScheduleItemIdsForLabel,
} from "../db/schedule";
import { runPlanningForUser } from "../ai/run-planning";
import {
  allDayBlockedReply,
  buildAllDayBlockedFollowUp,
  buildEmptyPlanFollowUp,
  buildMissedItemRescheduleFollowUp,
} from "./prompts";

export type FollowUpHandlerResult = {
  reply: string;
  planning?: Awaited<ReturnType<typeof runPlanningForUser>> | null;
  scheduleCount?: number;
  followUp?: FollowUpPrompt | null;
  planningError?: string;
  planChanged?: boolean;
};

function planningScheduleCount(
  planning: Awaited<ReturnType<typeof runPlanningForUser>> | null | undefined,
): number {
  if (!planning) return 0;
  const schedule = (planning as { schedule?: unknown[] }).schedule;
  return Array.isArray(schedule) ? schedule.length : 0;
}

function successReply(
  planning: Awaited<ReturnType<typeof runPlanningForUser>>,
): string {
  const count = planningScheduleCount(planning);
  const summary = (planning as { summary?: string }).summary ?? "";
  if (count > 0) {
    return `I've added ${count} block${count === 1 ? "" : "s"} to your schedule.${summary ? ` ${summary}` : ""}`;
  }
  return summary || "Your plan is ready.";
}

async function runUserPlanning(
  userId: string,
  scheduleAllDayEventIds?: string[],
  planningNote?: string | null,
) {
  return runPlanningForUser(userId, {
    immediate: true,
    trigger: "user_request",
    scheduleAllDayEventIds,
    planningNote,
  });
}

async function recoverPlanningFailure(
  userId: string,
  localDate: string,
  tz: string | null,
  err: unknown,
  defaultReply: string,
): Promise<FollowUpHandlerResult> {
  console.error("[follow-up] planning failed:", err);
  const schedule = await getTodaySchedule(userId, localDate, tz);
  if (schedule.length > 0) {
    return {
      reply: `I've added ${schedule.length} block${schedule.length === 1 ? "" : "s"} to your schedule.`,
      scheduleCount: schedule.length,
    };
  }
  return {
    reply: defaultReply,
    planningError: errorMessage(err),
  };
}

function handlePlanningResult(
  planning: Awaited<ReturnType<typeof runPlanningForUser>>,
  convertPrefix?: string,
): FollowUpHandlerResult {
  const count = planningScheduleCount(planning);
  const missed = (planning as { missedAllDayEventIds?: string[] })
    .missedAllDayEventIds;
  const summary = (planning as { summary?: string }).summary ?? "";

  if (count === 0) {
    return {
      reply:
        convertPrefix && summary
          ? `${convertPrefix}${summary}`
          : summary || "I couldn't find open time to schedule work today.",
      planning,
      scheduleCount: 0,
      followUp: buildEmptyPlanFollowUp(),
    };
  }

  if (missed && missed.length > 0) {
    return {
      reply: successReply(planning),
      planning,
      scheduleCount: count,
      followUp: buildEmptyPlanFollowUp(),
    };
  }

  return {
    reply: successReply(planning),
    planning,
    scheduleCount: count,
  };
}

async function handleMissedItemRemoveYes(
  userId: string,
  localDate: string,
  tz: string | null,
  payload: Record<string, unknown> | undefined,
): Promise<FollowUpHandlerResult> {
  const item = parseMissedItemPayload(payload);
  if (!item) {
    return { reply: "I couldn't tell which block to remove — try describing it again." };
  }

  const ids = await resolveScheduleItemIdsForLabel(
    userId,
    item.label,
    item.scheduleItemIds,
    localDate,
    tz,
  );

  if (ids.length === 0) {
    return {
      reply: `I couldn't find ${item.label} on today's schedule — it may already be removed.`,
    };
  }

  await cancelScheduleItems(userId, ids);
  return {
    reply: `Done — I've removed ${item.label} from today's plan.`,
    scheduleCount: 0,
    planChanged: true,
  };
}

async function handleMissedItemRemoveNo(
  payload: Record<string, unknown> | undefined,
): Promise<FollowUpHandlerResult> {
  const item = parseMissedItemPayload(payload);
  if (!item) {
    return { reply: "Got it — tell me if you'd like to adjust anything else." };
  }

  return {
    reply: `No problem — we'll keep ${item.label} on the plan.`,
    followUp: buildMissedItemRescheduleFollowUp(item),
  };
}

async function handleMissedItemRescheduleYes(
  payload: Record<string, unknown> | undefined,
): Promise<FollowUpHandlerResult> {
  const item = parseMissedItemPayload(payload);
  const label = item?.label ?? "that";
  return {
    reply: `When would work for you to fit in ${label} today?`,
  };
}

async function handleMissedItemRescheduleNo(
  payload: Record<string, unknown> | undefined,
): Promise<FollowUpHandlerResult> {
  const item = parseMissedItemPayload(payload);
  const label = item?.label ?? "it";
  return {
    reply: `Sounds good — we'll leave ${label} as is for now. Ask anytime if you want to adjust.`,
  };
}

export async function runFollowUpAction(
  userId: string,
  action: string,
  payload?: Record<string, unknown>,
): Promise<FollowUpHandlerResult> {
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? null;
  const localDate = localDateKey(tz);

  switch (action) {
    case "convert_all_day_events": {
      const dayEvents = await getDayEvents(userId, localDate, tz);
      const allDay = filterAllDayEvents(dayEvents);
      if (allDay.length === 0) {
        try {
          const planning = await runUserPlanning(userId);
          return handlePlanningResult(planning);
        } catch (err) {
          return recoverPlanningFailure(
            userId,
            localDate,
            tz,
            err,
            "I couldn't update your plan just now.",
          );
        }
      }

      try {
        const planning = await runUserPlanning(
          userId,
          allDay.map((e) => e.id),
        );
        return handlePlanningResult(
          planning,
          "I've updated your calendar. ",
        );
      } catch (err) {
        return recoverPlanningFailure(
          userId,
          localDate,
          tz,
          err,
          "I couldn't schedule your day just now.",
        );
      }
    }

    case "keep_all_day_events":
      return {
        reply:
          "Got it — I'll leave your all-day events as they are. Tell me if you change your mind or want to adjust something else.",
      };

    case "dismiss_plan":
      return {
        reply: "Sounds good — we'll keep today as is. Ask anytime if you want to replan.",
      };

    case "retry_plan": {
      const dayEvents = await getDayEvents(userId, localDate, tz);
      const allDay = filterAllDayEvents(dayEvents);
      if (allDay.length > 0) {
        return {
          reply: allDayBlockedReply(allDay),
          followUp: buildAllDayBlockedFollowUp(allDay),
        };
      }

      try {
        const planning = await runUserPlanning(userId);
        return handlePlanningResult(planning);
      } catch (err) {
        return recoverPlanningFailure(
          userId,
          localDate,
          tz,
          err,
          "Planning didn't work this time.",
        );
      }
    }

    case "missed_item_remove_yes":
      return handleMissedItemRemoveYes(userId, localDate, tz, payload);

    case "missed_item_remove_no":
      return handleMissedItemRemoveNo(payload);

    case "missed_item_reschedule_yes":
      return handleMissedItemRescheduleYes(payload);

    case "missed_item_reschedule_no":
      return handleMissedItemRescheduleNo(payload);

    default:
      return { reply: "" };
  }
}

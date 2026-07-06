import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { todayChatLimiter } from "../middleware/rateLimit";
import { ah } from "../lib/asyncHandler";
import { detectImmediatePlanIntent } from "../lib/plan-intent";
import {
  detectBulkMissedReport,
  detectMissedItemReport,
  detectRejectedTimeSlot,
  extractLabelFromTimeProposal,
} from "../lib/missed-item-intent";
import { buildTodayTimeContext, localDateKey } from "../lib/dates";
import { errorMessage } from "../lib/errors";
import { filterAllDayEvents } from "../lib/calendar-planning";
import { getProfile, upsertProfile } from "../services/db/profile";
import { getDayEvents } from "../services/db/calendar";
import {
  getTodaySchedule,
  resolveScheduleItemIdsForLabel,
} from "../services/db/schedule";
import { getTodayTasks } from "../services/db/tasks";
import { getActivePreferences } from "../services/db/preferences";
import {
  chatTodayCompanion,
  getTodayOpening,
} from "../services/ai/today-companion";
import { runPlanningForUser } from "../services/ai/run-planning";
import { runFollowUpAction } from "../services/follow-up/handlers";
import {
  hasHealthyConnection,
  importEvents,
} from "../services/integrations/google-calendar";
import {
  allDayBlockedReply,
  buildAllDayBlockedFollowUp,
  buildEmptyPlanFollowUp,
  buildMissedItemRemoveFollowUp,
  buildMissedItemRescheduleFollowUp,
  buildMissedItemsBulkRemoveFollowUp,
} from "../services/follow-up/prompts";
import type { FollowUpPrompt, MissedItemPayload } from "../lib/follow-up";
import { findFollowUpAction } from "../lib/follow-up";

export const todayRouter = Router();
todayRouter.use(requireAuth);

todayRouter.get(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const profile = await getProfile(userId);
    const tz = profile?.timezone ?? null;
    const localDate = localDateKey(tz);
    const [schedule, priorities, preferences] = await Promise.all([
      getTodaySchedule(userId, localDate, tz),
      getTodayTasks(userId, localDate, tz),
      getActivePreferences(userId),
    ]);
    res.json({ profile, schedule, priorities, preferences });
  }),
);

todayRouter.get(
  "/opening",
  ah(async (req, res) => {
    const message = await getTodayOpening(req.user!.id);
    res.json({ message });
  }),
);

const ChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1),
      }),
    )
    .min(1),
  followUpSelection: z
    .object({
      promptId: z.string(),
      optionId: z.string(),
      payload: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

function scheduleCountFromPlanning(planning: unknown): number {
  if (!planning || typeof planning !== "object") return 0;
  const schedule = (planning as { schedule?: unknown[] }).schedule;
  return Array.isArray(schedule) ? schedule.length : 0;
}

async function refreshCalendarIfConnected(userId: string, localDate: string) {
  if (await hasHealthyConnection(userId)) {
    await importEvents(userId, localDate);
  }
}

todayRouter.post(
  "/chat",
  todayChatLimiter,
  ah(async (req, res) => {
    const userId = req.user!.id;
    const body = ChatSchema.parse(req.body ?? {});
    const { messages, followUpSelection } = body;

    let planning: unknown = null;
    let planningError: string | undefined;
    let reply = "";
    let scheduleCount: number | undefined;
    let followUp: FollowUpPrompt | null | undefined;
    let planChanged: boolean | undefined;

    if (followUpSelection) {
      const action = findFollowUpAction(
        followUpSelection.promptId,
        followUpSelection.optionId,
      );
      if (action) {
        const handled = await runFollowUpAction(
          userId,
          action,
          followUpSelection.payload,
        );
        reply = handled.reply;
        planning = handled.planning ?? null;
        scheduleCount = handled.scheduleCount;
        followUp = handled.followUp ?? null;
        planningError = handled.planningError;
        planChanged = handled.planChanged;
        res.json({
          reply,
          planning,
          planningError,
          scheduleCount,
          followUp,
          planChanged,
        });
        return;
      }
    }

    const result = await chatTodayCompanion(userId, messages);

    const lastUser = messages.filter((m) => m.role === "user").pop()?.content ?? "";
    const actions = {
      ...result.actions,
      triggerPlanning:
        (result.actions?.triggerPlanning ?? false) ||
        detectImmediatePlanIntent(lastUser),
    };

    reply = result.reply;

    if (
      actions.followUpStage === "missed_items_bulk_remove" &&
      actions.missedItems.length > 0
    ) {
      followUp = buildMissedItemsBulkRemoveFollowUp(
        actions.missedItems,
        actions.deferToTomorrow,
      );
    } else if (
      actions.followUpStage === "missed_item_remove" &&
      actions.missedItem
    ) {
      followUp = buildMissedItemRemoveFollowUp(actions.missedItem);
    } else if (
      actions.followUpStage === "missed_item_reschedule" &&
      actions.missedItem
    ) {
      followUp = buildMissedItemRescheduleFollowUp(actions.missedItem);
    } else if (!followUp && !actions.triggerPlanning && !actions.planningMode) {
      const lastAssistant = messages
        .filter((m) => m.role === "assistant")
        .pop()?.content;

      const reported = detectMissedItemReport(lastUser);
      if (reported) {
        const profile = await getProfile(userId);
        const tz = profile?.timezone ?? null;
        const localDate = localDateKey(tz);
        const scheduleItemIds = await resolveScheduleItemIdsForLabel(
          userId,
          reported.label,
          undefined,
          localDate,
          tz,
        );
        const item: MissedItemPayload = {
          label: reported.label,
          scheduleItemIds,
        };
        followUp = buildMissedItemRemoveFollowUp(item);
      } else {
        const bulkReport = detectBulkMissedReport(lastUser);
        if (bulkReport) {
          const profile = await getProfile(userId);
          const tz = profile?.timezone ?? null;
          const localDate = localDateKey(tz);
          const schedule = await getTodaySchedule(userId, localDate, tz);
          const { schedulePast } = buildTodayTimeContext(tz, schedule);
          if (schedulePast.length > 0) {
            const items: MissedItemPayload[] = schedulePast.map((row) => ({
              label: row.title,
              scheduleItemIds: [row.id],
            }));
            followUp = buildMissedItemsBulkRemoveFollowUp(
              items,
              bulkReport.deferToTomorrow,
            );
          }
        } else if (detectRejectedTimeSlot(lastUser, lastAssistant)) {
          const label =
            extractLabelFromTimeProposal(lastAssistant ?? "") ??
            detectMissedItemReport(lastAssistant ?? "")?.label ??
            null;
          if (label) {
            const profile = await getProfile(userId);
            const tz = profile?.timezone ?? null;
            const localDate = localDateKey(tz);
            const scheduleItemIds = await resolveScheduleItemIdsForLabel(
              userId,
              label,
              undefined,
              localDate,
              tz,
            );
            const item: MissedItemPayload = { label, scheduleItemIds };
            followUp = buildMissedItemRescheduleFollowUp(item);
            reply =
              reply ||
              `No problem — want to try ${label} at another time today?`;
          }
        }
      }
    } else if (actions.planningMode || actions.weeklyPlanDay != null) {
      const profile = await getProfile(userId);
      if (profile) {
        const patch: Record<string, unknown> = {};
        if (actions.planningMode) patch.planning_mode = actions.planningMode;
        if (actions.weeklyPlanDay != null) patch.weekly_plan_day = actions.weeklyPlanDay;
        if (Object.keys(patch).length > 0) {
          await upsertProfile(userId, patch);
        }
      }
    }

    if (
      !followUp &&
      (actions.triggerPlanning || actions.planningMode)
    ) {
      const profile = await getProfile(userId);
      const tz = profile?.timezone ?? null;
      const localDate = localDateKey(tz);

      await refreshCalendarIfConnected(userId, localDate);

      const dayEvents = await getDayEvents(userId, localDate, tz);
      const allDay = filterAllDayEvents(dayEvents);

      if (allDay.length > 0) {
        reply = allDayBlockedReply(allDay);
        followUp = buildAllDayBlockedFollowUp(allDay);
      } else {
        try {
          planning = await runPlanningForUser(userId, {
            immediate: true,
            trigger: "user_request",
            planningNote: actions.planningNote ?? null,
          });
          scheduleCount = scheduleCountFromPlanning(planning);

          const empty = (planning as { empty?: boolean }).empty === true;
          const summary = (planning as { summary?: string }).summary ?? "";

          if (empty || scheduleCount === 0) {
            reply = summary || "I couldn't find open time to schedule work today.";
            followUp = buildEmptyPlanFollowUp();
          } else {
            reply = `I've added ${scheduleCount} block${scheduleCount === 1 ? "" : "s"} to your schedule.${summary ? ` ${summary}` : ""}`;
          }
        } catch (err) {
          planningError = errorMessage(
            err,
            "Planning failed. Please try again in a moment.",
          );
          console.error("[today/chat] planning failed:", err);
          reply =
            planningError ??
            "I couldn't update your schedule just now.";
          followUp = buildEmptyPlanFollowUp();
        }
      }
    }

    res.json({
      reply,
      planning,
      planningError,
      scheduleCount,
      followUp: followUp ?? null,
      planChanged,
    });
  }),
);

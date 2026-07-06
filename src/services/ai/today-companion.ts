import { InsufficientCreditsError } from "../credits";
import { z } from "zod";
import { callLlmJson, callLlmText } from "./llm";
import { TODAY_COMPANION_PROMPT, TODAY_OPENING_PROMPT } from "../../prompts/today-companion";
import { getProfile } from "../db/profile";
import { getTodaySchedule } from "../db/schedule";
import { getTodayTasks } from "../db/tasks";
import { getActivePreferences } from "../db/preferences";
import { getAgentOutput, upsertAgentOutput } from "../db/agent_outputs";
import { buildTodayTimeContext, localDateKey, localDayPart, type DayPart } from "../../lib/dates";
import { detectImmediatePlanIntent } from "../../lib/plan-intent";
import type { MissedItemPayload } from "../../lib/follow-up";
import {
  getTodayOpeningCached,
  setTodayOpeningCached,
} from "../cache/ephemeral-messages";

const MissedItemSchema = z
  .object({
    label: z.string(),
    scheduleItemIds: z.array(z.string()).optional(),
    taskId: z.string().nullable().optional(),
  })
  .nullable()
  .optional()
  .default(null);

const MissedItemsSchema = z
  .array(
    z.object({
      label: z.string(),
      scheduleItemIds: z.array(z.string()).optional(),
      taskId: z.string().nullable().optional(),
    }),
  )
  .optional()
  .default([]);

const FollowUpStageSchema = z
  .enum([
    "missed_item_remove",
    "missed_item_reschedule",
    "missed_items_bulk_remove",
  ])
  .nullable()
  .optional()
  .default(null);

const ChatActionSchema = z.object({
  reply: z.string(),
  actions: z
    .object({
      triggerPlanning: z.boolean().optional().default(false),
      planningMode: z.enum(["daily", "weekly"]).nullable().optional().default(null),
      weeklyPlanDay: z.number().int().min(0).max(6).nullable().optional().default(null),
      planningNote: z.string().nullable().optional().default(null),
      followUpStage: FollowUpStageSchema,
      missedItem: MissedItemSchema,
      missedItems: MissedItemsSchema,
      deferToTomorrow: z.boolean().optional().default(false),
      replanRemainder: z.boolean().optional().default(false),
    })
    .optional()
    .default({
      triggerPlanning: false,
      planningMode: null,
      weeklyPlanDay: null,
      planningNote: null,
      followUpStage: null,
      missedItem: null,
      missedItems: [],
      deferToTomorrow: false,
      replanRemainder: false,
    }),
});

const OpeningSchema = z.object({ message: z.string() });

type ChatMessage = { role: "user" | "assistant"; content: string };

export type CompanionActions = {
  triggerPlanning: boolean;
  planningMode: "daily" | "weekly" | null;
  weeklyPlanDay: number | null;
  planningNote: string | null;
  followUpStage:
    | "missed_item_remove"
    | "missed_item_reschedule"
    | "missed_items_bulk_remove"
    | null;
  missedItem: MissedItemPayload | null;
  missedItems: MissedItemPayload[];
  deferToTomorrow: boolean;
  replanRemainder: boolean;
};

function lastUserMessage(messages: ChatMessage[]): string {
  return messages.filter((m) => m.role === "user").pop()?.content ?? "";
}

function normalizeMissedItem(
  item: z.infer<typeof MissedItemSchema>,
): MissedItemPayload | null {
  if (!item?.label) return null;
  return {
    label: item.label,
    scheduleItemIds: item.scheduleItemIds,
    taskId: item.taskId ?? null,
  };
}

function normalizeMissedItems(
  items: z.infer<typeof MissedItemsSchema>,
): MissedItemPayload[] {
  return (items ?? [])
    .filter((item) => item.label?.trim())
    .map((item) => ({
      label: item.label.trim(),
      scheduleItemIds: item.scheduleItemIds,
      taskId: item.taskId ?? null,
    }));
}

function mergePlanIntent(
  actions: z.infer<typeof ChatActionSchema>["actions"],
  lastUser: string,
): CompanionActions {
  const followUpStage = actions?.followUpStage ?? null;
  const blocksPlanning =
    followUpStage === "missed_item_remove" ||
    followUpStage === "missed_items_bulk_remove";
  const triggerPlanning =
    !blocksPlanning &&
    ((actions?.triggerPlanning ?? false) || detectImmediatePlanIntent(lastUser));
  const missedItem = normalizeMissedItem(actions?.missedItem ?? null);

  return {
    triggerPlanning,
    planningMode: actions?.planningMode ?? null,
    weeklyPlanDay: actions?.weeklyPlanDay ?? null,
    planningNote: actions?.planningNote?.trim() || null,
    followUpStage,
    missedItem,
    missedItems: normalizeMissedItems(actions?.missedItems),
    deferToTomorrow: actions?.deferToTomorrow ?? false,
    replanRemainder: actions?.replanRemainder ?? false,
  };
}

async function generateOpeningMessage(
  userId: string,
  dateStr: string,
  planSummary?: string,
) {
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? null;

  const [schedule, priorities, preferences] = await Promise.all([
    getTodaySchedule(userId, dateStr, tz),
    getTodayTasks(userId, dateStr, tz),
    getActivePreferences(userId),
  ]);

  const timeContext = buildTodayTimeContext(tz, schedule);

  try {
    const result = await callLlmJson(
      [
        { role: "system", content: TODAY_OPENING_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            profile,
            schedule,
            priorities,
            preferences,
            date: dateStr,
            planSummary: planSummary ?? null,
            ...timeContext,
          }),
        },
      ],
      OpeningSchema,
      { userId, action: "today_opening" },
    );
    return result.message;
  } catch (err) {
    if (err instanceof InsufficientCreditsError) throw err;
    const name = profile?.first_name ?? "there";
    if (planSummary) {
      return planSummary;
    }
    const greeting =
      timeContext.dayPart === "morning"
        ? "Good morning"
        : timeContext.dayPart === "afternoon"
          ? "Good afternoon"
          : "Good evening";
    return `${greeting}, ${name}. Here's what today looks like — ask me if you want to adjust anything.`;
  }
}

export async function getTodayOpening(userId: string, dateStr?: string) {
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? null;
  const localDate = dateStr ?? localDateKey(tz);
  const currentDayPart = localDayPart(tz);

  const cachedRedis = await getTodayOpeningCached(userId, localDate);
  if (cachedRedis && cachedRedis.dayPart === currentDayPart) {
    return cachedRedis.message;
  }

  const cached = await getAgentOutput(userId, localDate, "night");
  const payload = cached?.payload as {
    openingMessage?: string;
    dayPart?: string;
  } | null;
  const opening = payload?.openingMessage;
  if (opening && payload?.dayPart === currentDayPart) {
    await setTodayOpeningCached(userId, localDate, {
      message: opening,
      dayPart: currentDayPart,
    });
    return opening;
  }

  const message = await generateOpeningMessage(userId, localDate);
  await setTodayOpeningCached(userId, localDate, {
    message,
    dayPart: currentDayPart,
  });
  return message;
}

export async function chatTodayCompanion(
  userId: string,
  messages: ChatMessage[],
  dateStr?: string,
) {
  const profile = await getProfile(userId);
  const localDate = dateStr ?? localDateKey(profile?.timezone);
  const tz = profile?.timezone ?? null;

  const [schedule, priorities, preferences] = await Promise.all([
    getTodaySchedule(userId, localDate, tz),
    getTodayTasks(userId, localDate, tz),
    getActivePreferences(userId),
  ]);

  const timeContext = buildTodayTimeContext(tz, schedule);
  const context = {
    profile,
    schedule,
    priorities,
    preferences,
    date: localDate,
    ...timeContext,
  };
  const lastUser = lastUserMessage(messages);

  try {
    const result = await callLlmJson(
      [
        { role: "system", content: TODAY_COMPANION_PROMPT },
        { role: "user", content: JSON.stringify({ context, messages }) },
      ],
      ChatActionSchema,
      { userId, action: "today_chat" },
    );
    return {
      reply: result.reply,
      actions: mergePlanIntent(result.actions, lastUser),
    };
  } catch (err) {
    if (err instanceof InsufficientCreditsError) throw err;
    const fallback = await callLlmText(
      [
        { role: "system", content: TODAY_COMPANION_PROMPT },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: JSON.stringify(context) },
      ],
      { userId, action: "today_chat_fallback" },
    );
    return {
      reply: fallback || "I'm here — tell me what you'd like to adjust today.",
      actions: mergePlanIntent(
        {
          triggerPlanning: false,
          planningMode: null,
          weeklyPlanDay: null,
          planningNote: null,
          followUpStage: null,
          missedItem: null,
          missedItems: [],
          deferToTomorrow: false,
          replanRemainder: false,
        },
        lastUser,
      ),
    };
  }
}

export async function storeOpeningMessage(
  userId: string,
  localDate: string,
  openingMessage: string,
  planSummary?: string,
  planningRunId?: string,
  dayPart?: DayPart,
) {
  const profile = await getProfile(userId);
  const resolvedDayPart = dayPart ?? localDayPart(profile?.timezone ?? null);

  await upsertAgentOutput(userId, localDate, "night", {
    openingMessage,
    dayPart: resolvedDayPart,
    planSummary: planSummary ?? null,
    planningRunId: planningRunId ?? null,
  });
  await setTodayOpeningCached(userId, localDate, {
    message: openingMessage,
    dayPart: resolvedDayPart,
  });
}

export async function buildOpeningFromPlan(
  userId: string,
  dateStr: string,
  summary: string,
) {
  try {
    return await generateOpeningMessage(userId, dateStr, summary);
  } catch {
    return summary || "Your plan is ready — take a look when you have a moment.";
  }
}

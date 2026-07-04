import { z } from "zod";
import { callLlmJson, callLlmText } from "./llm";
import { TODAY_COMPANION_PROMPT, TODAY_OPENING_PROMPT } from "../../prompts/today-companion";
import { getProfile } from "../db/profile";
import { getTodaySchedule } from "../db/schedule";
import { getTodayTasks } from "../db/tasks";
import { getActivePreferences } from "../db/preferences";
import { getAgentOutput, upsertAgentOutput } from "../db/agent_outputs";
import { localDateKey } from "../../lib/dates";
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

const ChatActionSchema = z.object({
  reply: z.string(),
  actions: z
    .object({
      triggerPlanning: z.boolean().optional().default(false),
      planningMode: z.enum(["daily", "weekly"]).nullable().optional().default(null),
      weeklyPlanDay: z.number().int().min(0).max(6).nullable().optional().default(null),
      planningNote: z.string().nullable().optional().default(null),
      followUpStage: z
        .enum(["missed_item_remove", "missed_item_reschedule"])
        .nullable()
        .optional()
        .default(null),
      missedItem: MissedItemSchema,
    })
    .optional()
    .default({
      triggerPlanning: false,
      planningMode: null,
      weeklyPlanDay: null,
      planningNote: null,
      followUpStage: null,
      missedItem: null,
    }),
});

const OpeningSchema = z.object({ message: z.string() });

type ChatMessage = { role: "user" | "assistant"; content: string };

export type CompanionActions = {
  triggerPlanning: boolean;
  planningMode: "daily" | "weekly" | null;
  weeklyPlanDay: number | null;
  planningNote: string | null;
  followUpStage: "missed_item_remove" | "missed_item_reschedule" | null;
  missedItem: MissedItemPayload | null;
};

function lastUserMessage(messages: ChatMessage[]): string {
  return messages.filter((m) => m.role === "user").pop()?.content ?? "";
}

function mergePlanIntent(
  actions: z.infer<typeof ChatActionSchema>["actions"],
  lastUser: string,
): CompanionActions {
  const triggerPlanning =
    (actions?.triggerPlanning ?? false) || detectImmediatePlanIntent(lastUser);
  const followUpStage = actions?.followUpStage ?? null;
  const missedItem = actions?.missedItem ?? null;

  return {
    triggerPlanning:
      followUpStage === "missed_item_remove" ? false : triggerPlanning,
    planningMode: actions?.planningMode ?? null,
    weeklyPlanDay: actions?.weeklyPlanDay ?? null,
    planningNote: actions?.planningNote?.trim() || null,
    followUpStage,
    missedItem: missedItem
      ? {
          label: missedItem.label,
          scheduleItemIds: missedItem.scheduleItemIds,
          taskId: missedItem.taskId ?? null,
        }
      : null,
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
          }),
        },
      ],
      OpeningSchema,
    );
    return result.message;
  } catch {
    const name = profile?.first_name ?? "there";
    if (planSummary) {
      return planSummary;
    }
    return `Good to see you, ${name}. Here's what today looks like — ask me if you want to adjust anything.`;
  }
}

export async function getTodayOpening(userId: string, dateStr?: string) {
  const profile = await getProfile(userId);
  const localDate = dateStr ?? localDateKey(profile?.timezone);

  const cachedRedis = await getTodayOpeningCached(userId, localDate);
  if (cachedRedis) return cachedRedis;

  const cached = await getAgentOutput(userId, localDate, "night");
  const opening = (cached?.payload as { openingMessage?: string } | null)?.openingMessage;
  if (opening) {
    await setTodayOpeningCached(userId, localDate, opening);
    return opening;
  }

  const message = await generateOpeningMessage(userId, localDate);
  await setTodayOpeningCached(userId, localDate, message);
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

  const context = { profile, schedule, priorities, preferences, date: localDate };
  const lastUser = lastUserMessage(messages);

  try {
    const result = await callLlmJson(
      [
        { role: "system", content: TODAY_COMPANION_PROMPT },
        { role: "user", content: JSON.stringify({ context, messages }) },
      ],
      ChatActionSchema,
    );
    return {
      reply: result.reply,
      actions: mergePlanIntent(result.actions, lastUser),
    };
  } catch {
    const fallback = await callLlmText([
      { role: "system", content: TODAY_COMPANION_PROMPT },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: JSON.stringify(context) },
    ]);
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
) {
  await upsertAgentOutput(userId, localDate, "night", {
    openingMessage,
    planSummary: planSummary ?? null,
    planningRunId: planningRunId ?? null,
  });
  await setTodayOpeningCached(userId, localDate, openingMessage);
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

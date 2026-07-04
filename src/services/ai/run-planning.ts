import type { Enums } from "../../types/database.types";
import { addDays, localDateKey } from "../../lib/dates";
import { getProfile } from "../db/profile";
import { generatePlan } from "./planner";
import {
  buildOpeningFromPlan,
  storeOpeningMessage,
} from "./today-companion";
import { clearTodayOpeningCached } from "../cache/ephemeral-messages";

export type RunPlanningOptions = {
  immediate?: boolean;
  trigger?: Enums<"planning_trigger">;
  scheduleAllDayEventIds?: string[];
  planningNote?: string | null;
};

function planOptions(options: RunPlanningOptions) {
  const userRequest = options.trigger === "user_request";
  return {
    requireItems: options.immediate === true && !userRequest,
    allowEmptyWithSummary: userRequest,
    scheduleAllDayEventIds: options.scheduleAllDayEventIds,
    planningNote: options.planningNote ?? null,
  };
}

async function persistOpeningMessage(
  userId: string,
  planDate: string,
  summary: string,
  planningRunId: string,
) {
  try {
    const opening = await buildOpeningFromPlan(userId, planDate, summary);
    await storeOpeningMessage(
      userId,
      planDate,
      opening,
      summary,
      planningRunId,
    );
  } catch (err) {
    console.error("[run-planning] storeOpeningMessage failed:", err);
  }
}

export async function runPlanningForUser(
  userId: string,
  options: RunPlanningOptions = {},
) {
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Profile not found");

  const mode = profile.planning_mode ?? "daily";
  const isPro = profile.subscription_tier === "pro";

  if (mode === "weekly" && !isPro) {
    return runDailyPlanning(userId, profile.timezone, options);
  }

  if (mode === "weekly") {
    return runWeeklyPlanning(userId, profile.timezone, options);
  }

  return runDailyPlanning(userId, profile.timezone, options);
}

async function runDailyPlanning(
  userId: string,
  timezone: string | null,
  options: RunPlanningOptions,
) {
  const today = localDateKey(timezone);
  const planDate = options.immediate ? today : addDays(today, 1);
  const trigger =
    options.trigger ??
    (options.immediate ? "preference_change" : "scheduled_nightly");

  if (options.immediate) {
    await clearTodayOpeningCached(userId, today);
  }

  const result = await generatePlan(
    userId,
    trigger,
    planDate,
    undefined,
    planOptions(options),
  );

  if (!result.empty && result.planning_run) {
    await persistOpeningMessage(
      userId,
      planDate,
      result.summary,
      result.planning_run.id,
    );
  }

  return { mode: "daily" as const, daysPlanned: 1, ...result };
}

async function runWeeklyPlanning(
  userId: string,
  timezone: string | null,
  options: RunPlanningOptions,
) {
  const trigger =
    options.trigger ??
    (options.immediate ? "preference_change" : "scheduled_weekly");

  const today = localDateKey(timezone);
  const start = options.immediate ? today : addDays(today, 1);
  let lastResult = null;

  if (options.immediate) {
    await clearTodayOpeningCached(userId, today);
  }

  const opts = planOptions(options);
  for (let i = 0; i < 7; i++) {
    const dateStr = addDays(start, i);
    lastResult = await generatePlan(userId, trigger, dateStr, undefined, opts);
  }

  if (lastResult && !lastResult.empty && lastResult.planning_run) {
    await persistOpeningMessage(
      userId,
      start,
      lastResult.summary,
      lastResult.planning_run.id,
    );
  }

  return { mode: "weekly" as const, daysPlanned: 7, ...lastResult! };
}

export function planningPrefsChanged(
  before: { planning_mode?: string | null; weekly_plan_day?: number | null },
  after: { planning_mode?: string | null; weekly_plan_day?: number | null },
) {
  return (
    before.planning_mode !== after.planning_mode ||
    before.weekly_plan_day !== after.weekly_plan_day
  );
}

import type { Enums } from "../../types/database.types";
import { addDays, localDateKey } from "../../lib/dates";
import { getProfile } from "../db/profile";
import { generatePlan } from "./planner";
import {
  buildOpeningFromPlan,
  storeOpeningMessage,
} from "./today-companion";
import { clearTodayOpeningCached } from "../cache/ephemeral-messages";
import { trackServerEvent } from "../analytics/posthog";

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

function durationBucket(startedAt: number): "lt2s" | "2-5s" | "5s+" {
  const elapsed = Date.now() - startedAt;
  if (elapsed < 2_000) return "lt2s";
  if (elapsed < 5_000) return "2-5s";
  return "5s+";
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

  const mode = profile.planning_mode ?? "weekly";
  const daysPlanned = mode === "biweekly" ? 14 : mode === "weekly" ? 7 : 1;
  const trigger =
    options.trigger ??
    (options.immediate
      ? "preference_change"
      : mode === "biweekly"
        ? "scheduled_biweekly"
        : mode === "weekly"
          ? "scheduled_weekly"
          : "scheduled_nightly");
  const startedAt = Date.now();

  try {
    const result =
      mode === "biweekly"
        ? await runHorizonPlanning(userId, profile.timezone, options, {
            mode: "biweekly",
            dayCount: 14,
            scheduledTrigger: "scheduled_biweekly",
          })
        : mode === "weekly"
          ? await runHorizonPlanning(userId, profile.timezone, options, {
              mode: "weekly",
              dayCount: 7,
              scheduledTrigger: "scheduled_weekly",
            })
          : await runDailyPlanning(userId, profile.timezone, options);

    trackServerEvent(userId, "server_planning_run", {
      mode,
      days_planned: daysPlanned,
      trigger,
      empty: result.empty,
      duration_ms_bucket: durationBucket(startedAt),
    });
    return result;
  } catch (err) {
    trackServerEvent(userId, "server_planning_run", {
      mode,
      days_planned: daysPlanned,
      trigger,
      empty: false,
      duration_ms_bucket: durationBucket(startedAt),
    });
    throw err;
  }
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

async function runHorizonPlanning(
  userId: string,
  timezone: string | null,
  options: RunPlanningOptions,
  horizon: {
    mode: "weekly" | "biweekly";
    dayCount: number;
    scheduledTrigger: Enums<"planning_trigger">;
  },
) {
  const trigger =
    options.trigger ??
    (options.immediate ? "preference_change" : horizon.scheduledTrigger);

  const today = localDateKey(timezone);
  const start = options.immediate ? today : addDays(today, 1);
  let lastResult = null;

  if (options.immediate) {
    await clearTodayOpeningCached(userId, today);
  }

  const opts = planOptions(options);
  for (let i = 0; i < horizon.dayCount; i++) {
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

  return {
    mode: horizon.mode,
    daysPlanned: horizon.dayCount,
    ...lastResult!,
  };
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

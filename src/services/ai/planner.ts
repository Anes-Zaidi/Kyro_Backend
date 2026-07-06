import { randomUUID } from "crypto";
import { z } from "zod";
import { callLlmJson } from "./llm";
import { PLANNER_PROMPT } from "../../prompts/planner";
import type { Enums } from "../../types/database.types";
import { getProfile } from "../db/profile";
import { getGoals } from "../db/goals";
import {
  applyPlannerTimesToEvents,
  getDayEvents,
} from "../db/calendar";
import { getActivePreferences } from "../db/preferences";
import { getTodaySchedule, upsertScheduleItems } from "../db/schedule";
import { createPlanningRun, deletePlanningRun } from "../db/planning";
import { localNowIso, toDateString } from "../../lib/dates";
import { filterAllDayEvents } from "../../lib/calendar-planning";
import { sanitizePlanItems } from "./planner-sanitize";
import {
  exportScheduleItems,
  hasHealthyConnection,
} from "../integrations/google-calendar";
import { deliverNotification } from "../notifications/dispatch";

const PlanSchema = z.object({
  summary: z.string(),
  items: z.array(
    z.object({
      title: z.string(),
      description: z.string().optional().default(""),
      start_at: z.string(),
      end_at: z.string(),
      priority: z.number().int().min(1).max(5).optional().default(3),
      task_id: z.string().optional().default(""),
      calendar_event_id: z.string().optional().default(""),
      ai_reason: z.string().optional().default(""),
    }),
  ),
});

type GoalWithTasks = Awaited<ReturnType<typeof getGoals>>[number];

function collectTaskIds(goals: GoalWithTasks[]): Set<string> {
  const ids = new Set<string>();
  for (const goal of goals) {
    const milestones = (goal as { milestones?: { tasks?: { id: string }[] }[] })
      .milestones ?? [];
    for (const milestone of milestones) {
      for (const task of milestone.tasks ?? []) {
        if (task?.id) ids.add(task.id);
      }
    }
  }
  return ids;
}

function countOpenTasks(goals: GoalWithTasks[]): number {
  let n = 0;
  for (const goal of goals) {
    const milestones = (goal as { milestones?: { tasks?: { id: string }[] }[] })
      .milestones ?? [];
    for (const milestone of milestones) {
      for (const task of milestone.tasks ?? []) {
        if (task?.id) n += 1;
      }
    }
  }
  return n;
}

export type GeneratePlanOptions = {
  requireItems?: boolean;
  allowEmptyWithSummary?: boolean;
  scheduleAllDayEventIds?: string[];
  planningNote?: string | null;
};

export type GeneratePlanResult = {
  summary: string;
  planning_run: Awaited<ReturnType<typeof createPlanningRun>> | null;
  schedule: Awaited<ReturnType<typeof upsertScheduleItems>>;
  empty?: boolean;
  missedAllDayEventIds?: string[];
};

/**
 * Reads the full user context, asks the planner LLM for a schedule, persists the
 * schedule items, and records the planning run. learned_preferences are injected
 * into the context so the plan reflects how the user actually works.
 */
export async function generatePlan(
  userId: string,
  trigger: Enums<"planning_trigger">,
  dateStr: string = toDateString(),
  focusGoalId?: string,
  options: GeneratePlanOptions = {},
): Promise<GeneratePlanResult> {
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? null;

  const userRequested = trigger === "user_request";

  const [goals, dayEvents, preferences, existingSchedule] = await Promise.all([
    getGoals(userId),
    getDayEvents(userId, dateStr, tz),
    getActivePreferences(userId),
    userRequested ? getTodaySchedule(userId, dateStr, tz) : Promise.resolve([]),
  ]);

  const scheduleAllDayIds = new Set(options.scheduleAllDayEventIds ?? []);
  const allDayEvents = filterAllDayEvents(dayEvents).filter(
    (e) => !scheduleAllDayIds.has(e.id),
  );
  const allDayEventsToSchedule = dayEvents.filter(
    (e) => scheduleAllDayIds.has(e.id) && e.is_all_day === true,
  );
  const adjustmentNote = options.planningNote?.trim() || null;

  const context = {
    date: dateStr,
    current_local_time: localNowIso(tz),
    user_requested_immediate_plan: userRequested,
    user_approved_all_day_scheduling: allDayEventsToSchedule.length > 0,
    all_day_events_to_schedule: allDayEventsToSchedule,
    existing_schedule_items: userRequested ? existingSchedule : undefined,
    profile,
    goals_with_milestones_and_tasks: goals,
    calendar_events: dayEvents,
    all_day_events: allDayEvents,
    learned_preferences: preferences,
    focus_goal_id: focusGoalId ?? null,
    planning_note: [
      focusGoalId
        ? "Prioritize scheduling tasks from focus_goal_id this week. Spread work across available days."
        : null,
      userRequested
        ? "User asked to plan now. Schedule work for the REMAINING time today starting from current_local_time. If returning empty items, summary MUST explain why clearly."
        : null,
      userRequested && existingSchedule.length > 0
        ? "existing_schedule_items shows the current plan. On replan or adjustment, start from those blocks and return the full updated day in items."
        : null,
      adjustmentNote
        ? `User requested adjustment: ${adjustmentNote}. Preserve existing schedule blocks unless the adjustment requires moving them.`
        : null,
      allDayEventsToSchedule.length > 0
        ? "User approved converting all-day events to timed blocks. Include each all_day_events_to_schedule entry with calendar_event_id and appropriate start/end times."
        : null,
    ]
      .filter(Boolean)
      .join(" "),
  };

  const plan = await callLlmJson(
    [
      { role: "system", content: PLANNER_PROMPT },
      { role: "user", content: JSON.stringify(context) },
    ],
    PlanSchema,
    { userId, action: "daily_plan" },
  );

  const runId = randomUUID();
  const validTaskIds = collectTaskIds(goals);
  const items = sanitizePlanItems(
    plan.items,
    validTaskIds,
    runId,
    scheduleAllDayIds.size > 0 ? scheduleAllDayIds : undefined,
  );

  console.info(
    `[planner] user=${userId} date=${dateStr} rawItems=${plan.items.length} sanitized=${items.length} openTasks=${countOpenTasks(goals)} allDay=${allDayEvents.length} summary="${plan.summary.slice(0, 80)}"`,
  );

  if (items.length === 0) {
    if (options.allowEmptyWithSummary) {
      return {
        summary: plan.summary,
        planning_run: null,
        schedule: [],
        empty: true,
      };
    }
    if (options.requireItems) {
      throw new Error("Planner returned no schedule blocks for this day");
    }
  }

  const run = await createPlanningRun(userId, trigger, plan.summary, runId);

  let schedule: Awaited<ReturnType<typeof upsertScheduleItems>>;
  try {
    schedule = await upsertScheduleItems(
      userId,
      items,
      dateStr,
      profile?.timezone,
    );
  } catch (err) {
    await deletePlanningRun(userId, runId).catch((cleanupErr) =>
      console.error("[planner] failed to delete orphan planning run:", cleanupErr),
    );
    throw err;
  }

  let missedAllDayEventIds: string[] | undefined;
  if (scheduleAllDayIds.size > 0) {
    const appliedIds = new Set(
      items
        .map((item) => item.calendar_event_id)
        .filter((id): id is string => Boolean(id)),
    );
    missedAllDayEventIds = [...scheduleAllDayIds].filter(
      (id) => !appliedIds.has(id),
    );
    if (missedAllDayEventIds.length > 0) {
      console.warn(
        `[planner] missed scheduling all-day events: ${missedAllDayEventIds.join(", ")}`,
      );
    }

    const assignments = items
      .filter((item) => item.calendar_event_id)
      .map((item) => ({
        calendar_event_id: item.calendar_event_id!,
        start_at: item.start_at,
        end_at: item.end_at,
      }));
    if (assignments.length > 0) {
      await applyPlannerTimesToEvents(userId, assignments);
    }
  }

  if (await hasHealthyConnection(userId)) {
    const exportResult = await exportScheduleItems(userId, schedule, tz);
    if (exportResult.failed > 0) {
      console.error(
        `[planner] google export: ${exportResult.exported} ok, ${exportResult.failed} failed`,
      );
    }
  }

  deliverNotification(userId, "plan_ready", {
    detail: plan.summary,
  }).catch((err) => console.error("[planner] plan_ready notify failed:", err));

  return {
    summary: plan.summary,
    planning_run: run,
    schedule,
    missedAllDayEventIds,
  };
}

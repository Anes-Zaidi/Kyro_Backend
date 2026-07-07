import { supabaseAdmin } from "../../lib/supabase";
import { localDateKey } from "../../lib/dates";
import {
  createBrainDump,
  finalizeBrainDumpClassification,
  getTodayBrainDumpsWithItems,
} from "../db/brain_dumps";
import { insertBrainDumpItems } from "../db/brain_dump_items";
import { createGoal, ensureInboxGoal, getGoals } from "../db/goals";
import { ensureInboxMilestone } from "../db/milestones";
import { getProfile } from "../db/profile";
import { createReminder, getAllReminders } from "../db/reminders";
import { createTask } from "../db/tasks";
import {
  TOUR_DEMO_DUMP_MARKER,
  TOUR_DEMO_GOAL_TITLE,
  TOUR_DEMO_ITEMS,
  TOUR_DEMO_REMINDER_CONTENT,
  TOUR_DEMO_TASK_TITLES,
  TOUR_DEMO_UNLOAD_TEXT,
  TOUR_DEMO_FOLLOW_UP_TITLE,
} from "./demo-fixtures";

export async function getOrCreateTourDemoUnload(userId: string) {
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? null;
  const date = localDateKey(tz);
  const dumps = await getTodayBrainDumpsWithItems(userId, date, tz);

  const existing = dumps.find((d) =>
    d.raw_content.startsWith(TOUR_DEMO_DUMP_MARKER),
  );
  if (existing) {
    return {
      brain_dump: existing,
      follow_up_item_id:
        existing.items.find(
          (i) =>
            i.suggested_title === TOUR_DEMO_FOLLOW_UP_TITLE &&
            i.action_status === "pending",
        )?.id ?? null,
    };
  }

  const rawContent = `${TOUR_DEMO_DUMP_MARKER}\n${TOUR_DEMO_UNLOAD_TEXT}`;
  const dump = await createBrainDump(userId, rawContent);

  const items = await insertBrainDumpItems(
    userId,
    dump.id,
    TOUR_DEMO_ITEMS.map((item, index) => ({
      content: item.content,
      classification: item.classification,
      suggested_title: item.suggested_title,
      reasoning: item.reasoning,
      suggest_reminder_at: item.suggest_reminder_at ?? null,
      suggested_goal_id: null,
      action_status: item.action_status,
      linked_entity_id: null,
      linked_entity_type: null,
      sort_order: index,
    })),
  );

  await finalizeBrainDumpClassification(userId, dump.id);

  const followUpItem = items.find(
    (i) => i.suggested_title === TOUR_DEMO_FOLLOW_UP_TITLE,
  );

  return {
    brain_dump: { ...dump, classification_status: "completed" as const, items },
    follow_up_item_id: followUpItem?.id ?? null,
  };
}

export async function seedTourWorkspace(userId: string) {
  const goals = await getGoals(userId);
  let demoGoal = goals.find((g) => g.title === TOUR_DEMO_GOAL_TITLE);

  if (!demoGoal) {
    const created = await createGoal(userId, {
      title: TOUR_DEMO_GOAL_TITLE,
      description: "Demo goal for the product tour — try AI breakdown.",
      why: "Stop letting life admin pile up.",
      priority: 2,
      target_date: null,
      life_area_id: null,
      status: "active",
      progress: 0,
    });
    demoGoal = { ...created, life_area: null, milestones: [] };
  }

  const inboxGoal = await ensureInboxGoal(userId);
  const { milestone: inboxMilestone } = await ensureInboxMilestone(userId);

  const { data: inboxTasks } = await supabaseAdmin
    .from("tasks")
    .select("id, title, milestones!inner(goal_id, goals!inner(user_id))")
    .eq("milestones.goals.user_id", userId)
    .in("title", [...TOUR_DEMO_TASK_TITLES]);

  const existingTitles = new Set(
    (inboxTasks ?? []).map((t) => t.title as string),
  );
  const createdTasks = [];

  for (const title of TOUR_DEMO_TASK_TITLES) {
    if (existingTitles.has(title)) continue;
    const task = await createTask(userId, {
      goal_id: inboxGoal.id,
      milestone_id: inboxMilestone.id,
      title,
    });
    createdTasks.push(task);
  }

  const reminders = await getAllReminders(userId);
  let demoReminder = reminders.find(
    (r) => r.content === TOUR_DEMO_REMINDER_CONTENT,
  );

  if (!demoReminder) {
    const remindAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    demoReminder = await createReminder(userId, {
      content: TOUR_DEMO_REMINDER_CONTENT,
      remind_at: remindAt,
      status: "pending",
      recurrence: null,
      recurrence_rule: null,
    });
  }

  return {
    goal: demoGoal,
    demo_goal_id: demoGoal.id,
    tasks_created: createdTasks.length,
    reminder: demoReminder,
    inbox_goal_id: inboxGoal.id,
  };
}

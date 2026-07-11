import { supabaseAdmin } from "../../lib/supabase";
import type {
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";
import { cancelScheduleItems } from "./schedule";
import { getProfile, upsertProfile } from "./profile";

export const INBOX_GOAL_TITLE = "Inbox";

export function isInboxGoal(goal: { title: string }) {
  return goal.title === INBOX_GOAL_TITLE;
}

/** System goal for unstructured tasks on the board Inbox column. */
export async function ensureInboxGoal(userId: string) {
  const profile = await getProfile(userId);

  const { data: matches, error: findError } = await supabaseAdmin
    .from("goals")
    .select("*")
    .eq("user_id", userId)
    .eq("title", INBOX_GOAL_TITLE)
    .order("created_at", { ascending: true });

  const list = matches ?? [];

  if (findError) throw findError;

  if (list.length === 0) {
    const goal = await createGoal(userId, {
      title: INBOX_GOAL_TITLE,
      description: "Quick captures before you sort them into goals.",
      why: null,
      priority: 1,
      target_date: null,
      life_area_id: null,
      status: "active",
      progress: 0,
    });
    if (profile) {
      await upsertProfile(userId, { inbox_goal_id: goal.id });
    }
    return goal;
  }

  let chosen = list[0];
  if (profile?.inbox_goal_id) {
    const linked = list.find((g) => g.id === profile.inbox_goal_id);
    if (linked) chosen = linked;
  } else if (profile) {
    await upsertProfile(userId, { inbox_goal_id: chosen.id });
  }

  return chosen;
}

/** Goals with their milestones (and each milestone's tasks) joined. */
export async function getGoals(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("goals")
    .select(
      `*,
       life_area:life_areas(id, name, color, icon),
       milestones(*, tasks(*))`,
    )
    .eq("user_id", userId)
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createGoal(
  userId: string,
  input: Omit<TablesInsert<"goals">, "user_id">,
) {
  const { data, error } = await supabaseAdmin
    .from("goals")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateGoal(
  userId: string,
  id: string,
  patch: TablesUpdate<"goals">,
) {
  const { data, error } = await supabaseAdmin
    .from("goals")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/** Recalculates a goal's progress from its milestones' completion ratio. */
export async function updateGoalProgress(userId: string, goalId: string) {
  const { data: milestones, error } = await supabaseAdmin
    .from("milestones")
    .select("status")
    .eq("goal_id", goalId);

  if (error) throw error;

  const total = milestones?.length ?? 0;
  const completed =
    milestones?.filter((m) => m.status === "completed").length ?? 0;
  const progress = total === 0 ? 0 : Math.round((completed / total) * 100);

  return updateGoal(userId, goalId, { progress });
}

export async function getGoalById(userId: string, goalId: string) {
  const goals = await getGoals(userId);
  return goals.find((g) => g.id === goalId) ?? null;
}

export async function deleteGoal(userId: string, goalId: string) {
  const goal = await getGoalById(userId, goalId);
  if (!goal) {
    throw new Error("Goal not found");
  }
  if (isInboxGoal(goal)) {
    throw new Error("Inbox goal cannot be deleted");
  }

  const milestoneIds = (goal.milestones ?? []).map((m) => m.id);
  const taskIds = (goal.milestones ?? []).flatMap(
    (m) => (m.tasks ?? []).map((t) => t.id),
  );

  if (taskIds.length > 0) {
    const { data: scheduleRows, error: scheduleError } = await supabaseAdmin
      .from("schedule_items")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "scheduled")
      .in("task_id", taskIds);

    if (scheduleError) throw scheduleError;

    const scheduleIds = (scheduleRows ?? []).map((row) => row.id);
    if (scheduleIds.length > 0) {
      await cancelScheduleItems(userId, scheduleIds);
    }

    const { error: taskDeleteError } = await supabaseAdmin
      .from("tasks")
      .delete()
      .in("id", taskIds);

    if (taskDeleteError) throw taskDeleteError;
  }

  if (milestoneIds.length > 0) {
    const { error: milestoneDeleteError } = await supabaseAdmin
      .from("milestones")
      .delete()
      .in("id", milestoneIds);

    if (milestoneDeleteError) throw milestoneDeleteError;
  }

  await supabaseAdmin
    .from("brain_dump_items")
    .update({ suggested_goal_id: null })
    .eq("suggested_goal_id", goalId);

  await supabaseAdmin
    .from("ideas")
    .update({ promoted_goal_id: null })
    .eq("promoted_goal_id", goalId);

  await supabaseAdmin
    .from("reminders")
    .update({ linked_goal_id: null })
    .eq("linked_goal_id", goalId);

  await supabaseAdmin
    .from("journal_entries")
    .update({ linked_goal_id: null })
    .eq("linked_goal_id", goalId);

  const { error } = await supabaseAdmin
    .from("goals")
    .delete()
    .eq("id", goalId)
    .eq("user_id", userId);

  if (error) throw error;
  return { id: goalId };
}

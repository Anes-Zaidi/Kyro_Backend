import { supabaseAdmin } from "../../lib/supabase";
import type {
  Enums,
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";
import { ensureInboxGoal, updateGoalProgress } from "./goals";

export const INBOX_MILESTONE_TITLE = "Inbox";

/** Milestones don't carry user_id — ownership is verified via the parent goal. */
async function assertOwnership(userId: string, milestoneId: string) {
  const { data, error } = await supabaseAdmin
    .from("milestones")
    .select("id, goal_id, goals!inner(user_id)")
    .eq("id", milestoneId)
    .eq("goals.user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Milestone not found");
  return data;
}

async function assertGoalOwnership(userId: string, goalId: string) {
  const { data, error } = await supabaseAdmin
    .from("goals")
    .select("id")
    .eq("id", goalId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Goal not found");
  return data;
}

export async function getMilestones(userId: string, goalId: string) {
  const { data, error } = await supabaseAdmin
    .from("milestones")
    .select("*, goals!inner(user_id)")
    .eq("goal_id", goalId)
    .eq("goals.user_id", userId)
    .order("display_order", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createMilestone(
  userId: string,
  goalId: string,
  input: Omit<TablesInsert<"milestones">, "goal_id">,
) {
  await assertGoalOwnership(userId, goalId);

  const { data, error } = await supabaseAdmin
    .from("milestones")
    .insert({ ...input, goal_id: goalId })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/** Milestone bucket for the system Inbox goal on the tasks board. */
export async function ensureInboxMilestone(userId: string) {
  const goal = await ensureInboxGoal(userId);
  const milestones = await getMilestones(userId, goal.id);
  const existing = milestones.find((m) => m.title === INBOX_MILESTONE_TITLE);
  if (existing) return { goal, milestone: existing };

  const milestone = await createMilestone(userId, goal.id, {
    title: INBOX_MILESTONE_TITLE,
    status: "pending",
    display_order: 0,
  });
  return { goal, milestone };
}

/** Creates a default bucket milestone when a goal has none yet. */
export async function ensureDefaultMilestone(userId: string, goalId: string) {
  const existing = await getMilestones(userId, goalId);
  if (existing.length > 0) return existing[0];

  return createMilestone(userId, goalId, {
    title: "Tasks",
    status: "pending",
    display_order: 0,
  });
}

export async function assertMilestoneOwnership(
  userId: string,
  milestoneId: string,
) {
  return assertOwnership(userId, milestoneId);
}

export async function updateMilestoneStatus(
  userId: string,
  milestoneId: string,
  status: Enums<"milestone_status">,
) {
  const { goal_id } = await assertOwnership(userId, milestoneId);

  const patch: TablesUpdate<"milestones"> = {
    status,
    updated_at: new Date().toISOString(),
    completed_at: status === "completed" ? new Date().toISOString() : null,
  };

  const { data, error } = await supabaseAdmin
    .from("milestones")
    .update(patch)
    .eq("id", milestoneId)
    .select("*")
    .single();

  if (error) throw error;

  await updateGoalProgress(userId, goal_id);
  return data;
}

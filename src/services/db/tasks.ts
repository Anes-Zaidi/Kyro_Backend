import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, TablesInsert, TablesUpdate } from "../../types/database.types";
import { dayBoundsForDate } from "../../lib/dates";
import {
  assertMilestoneOwnership,
  ensureDefaultMilestone,
} from "./milestones";

/**
 * High-importance tasks (importance >= 3) that are pending/scheduled and either
 * have no deadline or are due today. Tasks carry no user_id, so ownership is
 * filtered through milestones -> goals.
 */
export async function getTodayTasks(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
) {
  const { end } = dayBoundsForDate(dateStr, timezone);

  const { data, error } = await supabaseAdmin
    .from("tasks")
    .select(
      "*, milestones!inner(id, title, goal_id, goals!inner(id, title, user_id))",
    )
    .eq("milestones.goals.user_id", userId)
    .gte("importance", 3)
    .in("status", ["pending", "scheduled", "in_progress"])
    .or(`deadline.is.null,deadline.lte.${end}`)
    .order("importance", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/**
 * All open goal-linked tasks for the unified /tasks view, with their parent
 * goal + milestone titles. Ownership filtered through milestones -> goals.
 */
export async function getGoalTasks(
  userId: string,
  statusFilter: "open" | "completed" | "all" = "open",
) {
  let query = supabaseAdmin
    .from("tasks")
    .select(
      "*, milestones!inner(id, title, goal_id, goals!inner(id, title, user_id))",
    )
    .eq("milestones.goals.user_id", userId);

  if (statusFilter === "open") {
    query = query.in("status", ["pending", "scheduled", "in_progress"]);
  } else if (statusFilter === "completed") {
    query = query.eq("status", "completed");
  }

  const { data, error } = await query
    .order("importance", { ascending: false })
    .order("deadline", { ascending: true, nullsFirst: false });

  if (error) throw error;
  return data ?? [];
}

async function assertOwnership(userId: string, taskId: string) {
  const { data, error } = await supabaseAdmin
    .from("tasks")
    .select("id, milestones!inner(goals!inner(user_id))")
    .eq("id", taskId)
    .eq("milestones.goals.user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Task not found");
  return data;
}

export async function updateTaskStatus(
  userId: string,
  taskId: string,
  status: Enums<"task_status">,
) {
  return updateTask(userId, taskId, { status });
}

export type TaskPatch = {
  title?: string;
  description?: string | null;
  deadline?: string | null;
  importance?: number;
  estimated_minutes?: number | null;
  energy_level?: Enums<"energy_level"> | null;
  status?: Enums<"task_status">;
  milestone_id?: string;
  goal_id?: string;
};

export async function updateTask(
  userId: string,
  taskId: string,
  patch: TaskPatch,
) {
  await assertOwnership(userId, taskId);

  const row: TablesUpdate<"tasks"> = {
    updated_at: new Date().toISOString(),
  };

  if (patch.milestone_id !== undefined) {
    await assertMilestoneOwnership(userId, patch.milestone_id);
    row.milestone_id = patch.milestone_id;
  } else if (patch.goal_id !== undefined) {
    const milestone = await ensureDefaultMilestone(userId, patch.goal_id);
    row.milestone_id = milestone.id;
  }

  if (patch.title !== undefined) row.title = patch.title;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.deadline !== undefined) row.deadline = patch.deadline;
  if (patch.importance !== undefined) row.importance = patch.importance;
  if (patch.estimated_minutes !== undefined) {
    row.estimated_minutes = patch.estimated_minutes;
  }
  if (patch.energy_level !== undefined) row.energy_level = patch.energy_level;
  if (patch.status !== undefined) {
    row.status = patch.status;
    row.completed_at =
      patch.status === "completed" ? new Date().toISOString() : null;
  }

  const { data, error } = await supabaseAdmin
    .from("tasks")
    .update(row)
    .eq("id", taskId)
    .select(
      "*, milestones!inner(id, title, goal_id, goals!inner(id, title, user_id))",
    )
    .single();

  if (error) throw error;
  return data;
}

export async function createTask(
  userId: string,
  input: {
    goal_id: string;
    milestone_id?: string;
    title: string;
    deadline?: string | null;
  },
) {
  let milestoneId = input.milestone_id;
  if (!milestoneId) {
    const milestone = await ensureDefaultMilestone(userId, input.goal_id);
    milestoneId = milestone.id;
  } else {
    await assertMilestoneOwnership(userId, milestoneId);
  }

  const row: TablesInsert<"tasks"> = {
    milestone_id: milestoneId,
    title: input.title,
    deadline: input.deadline ?? null,
    status: "pending",
    importance: 3,
  };

  const { data, error } = await supabaseAdmin
    .from("tasks")
    .insert(row)
    .select(
      "*, milestones!inner(id, title, goal_id, goals!inner(id, title, user_id))",
    )
    .single();

  if (error) throw error;
  return data;
}

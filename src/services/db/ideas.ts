import { supabaseAdmin } from "../../lib/supabase";
import type {
  Enums,
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";
import {
  assignIdeasToDefaultColumns,
  ensureIdeaColumns,
  getIdeaColumns,
} from "./idea-columns";
import { createGoal } from "./goals";
import { createTask } from "./tasks";
import { getOrCreateInboxGoal } from "../ai/brain-dump-router";

export async function getIdeas(
  userId: string,
  opts?: { status?: Enums<"idea_status"> | "active" },
) {
  let query = supabaseAdmin
    .from("ideas")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (opts?.status === "active") {
    query = query.in("status", ["saved", "exploring"]);
  } else if (opts?.status) {
    query = query.eq("status", opts.status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getIdea(userId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from("ideas")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getIdeasBoard(userId: string) {
  await assignIdeasToDefaultColumns(userId);
  const [columns, ideas] = await Promise.all([
    getIdeaColumns(userId),
    getIdeas(userId, {}),
  ]);
  return {
    columns,
    ideas: ideas.filter((idea) => idea.status !== "promoted"),
  };
}

export async function createIdea(
  userId: string,
  input: Omit<TablesInsert<"ideas">, "user_id">,
) {
  const { data, error } = await supabaseAdmin
    .from("ideas")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateIdea(
  userId: string,
  id: string,
  patch: TablesUpdate<"ideas">,
) {
  const { data, error } = await supabaseAdmin
    .from("ideas")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function archiveIdea(userId: string, id: string) {
  return updateIdea(userId, id, { status: "archived" });
}

export async function promoteIdea(
  userId: string,
  id: string,
  opts: { target: "goal" | "task"; goal_id?: string | null },
) {
  const idea = await getIdea(userId, id);
  if (!idea) throw new Error("Idea not found");

  if (opts.target === "goal") {
    const goal = await createGoal(userId, {
      title: idea.title,
      description: idea.description,
      status: "active",
      priority: 3,
      progress: 0,
      life_area_id: idea.life_area_id,
    });
    return updateIdea(userId, id, {
      status: "promoted",
      promoted_goal_id: goal.id,
    });
  }

  const resolvedGoalId =
    opts.goal_id ?? (await getOrCreateInboxGoal(userId)).id;
  const task = await createTask(userId, {
    goal_id: resolvedGoalId,
    title: idea.title,
  });

  return updateIdea(userId, id, {
    status: "promoted",
    promoted_task_id: task.id,
  });
}

import { supabaseAdmin } from "../../lib/supabase";
import type {
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";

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

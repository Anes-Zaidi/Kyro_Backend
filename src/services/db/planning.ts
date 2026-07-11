import { supabaseAdmin } from "../../lib/supabase";
import type { Enums } from "../../types/database.types";

export async function createPlanningRun(
  userId: string,
  trigger: Enums<"planning_trigger">,
  summary?: string | null,
  id?: string,
) {
  const { data, error } = await supabaseAdmin
    .from("planning_runs")
    .insert({ id, user_id: userId, trigger, summary: summary ?? null })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deletePlanningRun(userId: string, runId: string) {
  const { error } = await supabaseAdmin
    .from("planning_runs")
    .delete()
    .eq("id", runId)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function getLatestPlanningRun(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("planning_runs")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Latest run for a scheduled horizon trigger (weekly / biweekly). */
export async function getLatestPlanningRunByTrigger(
  userId: string,
  trigger: Enums<"planning_trigger">,
) {
  const { data, error } = await supabaseAdmin
    .from("planning_runs")
    .select("*")
    .eq("user_id", userId)
    .eq("trigger", trigger)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

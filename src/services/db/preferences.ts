import { supabaseAdmin } from "../../lib/supabase";
import type { Enums } from "../../types/database.types";

export async function getActivePreferences(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("learned_preferences")
    .select("*")
    .eq("user_id", userId)
    .eq("active", true)
    .order("confidence", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

type PreferenceInput = {
  category: Enums<"preference_category">;
  insight: string;
  source: Enums<"preference_source">;
  confidence?: number;
  source_event_id?: string | null;
};

/**
 * Upserts a learned preference. If a very similar active insight already exists
 * in the same category, its confidence is nudged upward instead of inserting a
 * duplicate.
 */
export async function upsertPreference(
  userId: string,
  input: PreferenceInput,
) {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("learned_preferences")
    .select("*")
    .eq("user_id", userId)
    .eq("category", input.category)
    .eq("active", true);

  if (fetchError) throw fetchError;

  const normalized = input.insight.trim().toLowerCase();
  const match = existing?.find(
    (p) => p.insight.trim().toLowerCase() === normalized,
  );

  if (match) {
    const nextConfidence = Math.min(
      1,
      (match.confidence ?? 0.5) + 0.1,
    );
    const { data, error } = await supabaseAdmin
      .from("learned_preferences")
      .update({
        confidence: nextConfidence,
        updated_at: new Date().toISOString(),
      })
      .eq("id", match.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) throw error;
    return data;
  }

  const { data, error } = await supabaseAdmin
    .from("learned_preferences")
    .insert({
      user_id: userId,
      category: input.category,
      insight: input.insight,
      source: input.source,
      confidence: input.confidence ?? 0.5,
      source_event_id: input.source_event_id ?? null,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deactivatePreference(userId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from("learned_preferences")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

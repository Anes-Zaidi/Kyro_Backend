import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Tables } from "../../types/database.types";

type ProfileRow = Tables<"profiles">;
type LifeAreaRow = Tables<"life_areas">;

type PreferenceInput = {
  category: Enums<"preference_category">;
  insight: string;
  source: Enums<"preference_source">;
  confidence?: number;
  source_event_id?: string | null;
};

function formatTimeLabel(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  return value.slice(0, 5);
}

async function upsertPreferenceBySourceId(
  userId: string,
  sourceEventId: string,
  input: Omit<PreferenceInput, "source_event_id">,
) {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("learned_preferences")
    .select("*")
    .eq("user_id", userId)
    .eq("source_event_id", sourceEventId)
    .maybeSingle();

  if (fetchError) throw fetchError;

  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("learned_preferences")
      .update({
        category: input.category,
        insight: input.insight,
        source: input.source,
        confidence: input.confidence ?? existing.confidence ?? 0.8,
        active: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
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
      confidence: input.confidence ?? 0.8,
      source_event_id: sourceEventId,
      active: true,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deactivatePreferenceBySourceId(
  userId: string,
  sourceEventId: string,
) {
  const { error } = await supabaseAdmin
    .from("learned_preferences")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("source_event_id", sourceEventId);

  if (error) throw error;
}

/** Mirror profile + life-area facts into learned_preferences for the Me page. */
export async function syncProfileLearnedPreferences(
  userId: string,
  profile: ProfileRow | null,
  lifeAreas: LifeAreaRow[],
) {
  if (!profile) return;

  const styleLabels: Record<string, string> = {
    structured: "structured",
    balanced: "balanced",
    flexible: "flexible",
  };

  if (profile.planning_style) {
    await upsertPreferenceBySourceId(userId, "profile:planning_style", {
      category: "pacing",
      insight: `Prefers ${styleLabels[profile.planning_style] ?? profile.planning_style} planning days`,
      source: "explicit_statement",
      confidence: 0.9,
    });
  }

  const wake = formatTimeLabel(profile.wake_up_time);
  const sleep = formatTimeLabel(profile.sleep_time);
  if (wake) {
    await upsertPreferenceBySourceId(userId, "profile:wake_up_time", {
      category: "timing",
      insight: `Usually wakes around ${wake}`,
      source: "explicit_statement",
      confidence: 0.85,
    });
  }
  if (sleep) {
    await upsertPreferenceBySourceId(userId, "profile:sleep_time", {
      category: "timing",
      insight: `Usually sleeps around ${sleep}`,
      source: "explicit_statement",
      confidence: 0.85,
    });
  }

  const workStart = formatTimeLabel(profile.preferred_work_start);
  const workEnd = formatTimeLabel(profile.preferred_work_end);
  if (workStart && workEnd) {
    await upsertPreferenceBySourceId(userId, "profile:work_window", {
      category: "energy",
      insight: `Preferred work window ${workStart}–${workEnd}`,
      source: "explicit_statement",
      confidence: 0.85,
    });
  }

  const activeAreaIds = new Set<string>();
  for (const area of lifeAreas) {
    activeAreaIds.add(area.id);
    await upsertPreferenceBySourceId(userId, `profile:life_area:${area.id}`, {
      category: "goal_approach",
      insight: `Tracks life area: ${area.name}`,
      source: "explicit_statement",
      confidence: 0.75,
    });
  }

  const { data: areaPrefs, error } = await supabaseAdmin
    .from("learned_preferences")
    .select("id, source_event_id")
    .eq("user_id", userId)
    .eq("active", true)
    .like("source_event_id", "profile:life_area:%");

  if (error) throw error;

  for (const pref of areaPrefs ?? []) {
    const areaId = pref.source_event_id?.replace("profile:life_area:", "");
    if (areaId && !activeAreaIds.has(areaId)) {
      await deactivatePreference(userId, pref.id);
    }
  }
}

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

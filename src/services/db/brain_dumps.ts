import { supabaseAdmin } from "../../lib/supabase";
import type { Enums } from "../../types/database.types";
import { dayBoundsForDate } from "../../lib/dates";

export async function getTodayBrainDumps(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
) {
  const { start, end } = dayBoundsForDate(dateStr, timezone);

  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .select("*")
    .eq("user_id", userId)
    .gte("created_at", start)
    .lte("created_at", end)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function getBrainDump(userId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createBrainDump(userId: string, rawContent: string) {
  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .insert({ user_id: userId, raw_content: rawContent })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/** Writes the AI classification result back onto a brain dump record. */
export async function classifyBrainDump(
  userId: string,
  id: string,
  classification: Enums<"brain_dump_classification">,
  reasoning?: string | null,
  linkedEntityId?: string | null,
  linkedEntityType?: Enums<"linked_entity_type"> | null,
) {
  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .update({
      classified_as: classification,
      ai_reasoning: reasoning ?? null,
      linked_entity_id: linkedEntityId ?? null,
      linked_entity_type: linkedEntityType ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

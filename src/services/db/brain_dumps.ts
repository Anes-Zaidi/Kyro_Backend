import { supabaseAdmin } from "../../lib/supabase";
import type { Enums } from "../../types/database.types";
import { dayBoundsForDate } from "../../lib/dates";
import { getItemsForDumps } from "./brain_dump_items";
import type { BrainDumpItemRow } from "./brain_dump_items";

export type BrainDumpWithItems = Awaited<
  ReturnType<typeof getTodayBrainDumpsWithItems>
>[number];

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

export async function getTodayBrainDumpsWithItems(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
) {
  const dumps = await getTodayBrainDumps(userId, dateStr, timezone);
  const dumpIds = dumps.map((d) => d.id);
  const allItems = await getItemsForDumps(dumpIds);
  const itemsByDump = new Map<string, BrainDumpItemRow[]>();

  for (const item of allItems) {
    const list = itemsByDump.get(item.brain_dump_id) ?? [];
    list.push(item);
    itemsByDump.set(item.brain_dump_id, list);
  }

  return dumps.map((dump) => ({
    ...dump,
    classification_status: dump.classification_status ?? "pending",
    items: itemsByDump.get(dump.id) ?? [],
  }));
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
    .insert({
      user_id: userId,
      raw_content: rawContent,
      classification_status: "pending",
    })
    .select("*")
    .single();

  if (error) throw error;
  return { ...data, items: [] as BrainDumpItemRow[] };
}

export async function setClassificationStatus(
  userId: string,
  id: string,
  status: Enums<"brain_dump_classification_status">,
  error?: string | null,
) {
  const { data, error: dbError } = await supabaseAdmin
    .from("brain_dumps")
    .update({
      classification_status: status,
      classification_error: error ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (dbError) throw dbError;
  return data;
}

export async function resetClassification(userId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .update({
      classification_status: "pending",
      classification_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function finalizeBrainDumpClassification(
  userId: string,
  id: string,
) {
  const { data, error } = await supabaseAdmin
    .from("brain_dumps")
    .update({
      classification_status: "completed",
      classification_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

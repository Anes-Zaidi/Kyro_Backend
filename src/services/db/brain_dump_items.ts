import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Tables, TablesInsert, TablesUpdate } from "../../types/database.types";

export type BrainDumpItemRow = Tables<"brain_dump_items">;

export async function getItemsForDumps(dumpIds: string[]) {
  if (dumpIds.length === 0) return [];

  const { data, error } = await supabaseAdmin
    .from("brain_dump_items")
    .select("*")
    .in("brain_dump_id", dumpIds)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function getBrainDumpItem(userId: string, itemId: string) {
  const { data, error } = await supabaseAdmin
    .from("brain_dump_items")
    .select("*")
    .eq("id", itemId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function insertBrainDumpItems(
  userId: string,
  brainDumpId: string,
  items: Omit<
    TablesInsert<"brain_dump_items">,
    "id" | "user_id" | "brain_dump_id" | "created_at" | "updated_at"
  >[],
) {
  const rows = items.map((item, index) => ({
    ...item,
    user_id: userId,
    brain_dump_id: brainDumpId,
    sort_order: item.sort_order ?? index,
  }));

  const { data, error } = await supabaseAdmin
    .from("brain_dump_items")
    .insert(rows)
    .select("*");

  if (error) throw error;
  return data ?? [];
}

export async function deleteItemsForDump(userId: string, brainDumpId: string) {
  const { error } = await supabaseAdmin
    .from("brain_dump_items")
    .delete()
    .eq("brain_dump_id", brainDumpId)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function updateBrainDumpItem(
  userId: string,
  itemId: string,
  patch: TablesUpdate<"brain_dump_items">,
) {
  const { data, error } = await supabaseAdmin
    .from("brain_dump_items")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function setItemActionStatus(
  userId: string,
  itemId: string,
  actionStatus: Enums<"brain_dump_action_status">,
  linked?: {
    linked_entity_id?: string | null;
    linked_entity_type?: Enums<"linked_entity_type"> | null;
  },
) {
  return updateBrainDumpItem(userId, itemId, {
    action_status: actionStatus,
    linked_entity_id: linked?.linked_entity_id ?? null,
    linked_entity_type: linked?.linked_entity_type ?? null,
  });
}

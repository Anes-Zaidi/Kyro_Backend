import { supabaseAdmin } from "../../lib/supabase";
import type { Tables, TablesInsert, TablesUpdate } from "../../types/database.types";

export type IdeaColumnRow = Tables<"idea_columns">;

const DEFAULT_COLUMN_NAMES = ["Backlog", "Exploring", "Someday"];

export async function getIdeaColumns(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("idea_columns")
    .select("*")
    .eq("user_id", userId)
    .order("display_order", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function ensureIdeaColumns(userId: string) {
  const existing = await getIdeaColumns(userId);
  if (existing.length > 0) return existing;

  const rows: TablesInsert<"idea_columns">[] = DEFAULT_COLUMN_NAMES.map(
    (name, index) => ({
      user_id: userId,
      name,
      display_order: index,
    }),
  );

  const { data, error } = await supabaseAdmin
    .from("idea_columns")
    .insert(rows)
    .select("*");

  if (error) throw error;
  return data ?? [];
}

export async function createIdeaColumn(userId: string, name: string) {
  const columns = await ensureIdeaColumns(userId);
  const nextOrder =
    columns.reduce((max, col) => Math.max(max, col.display_order ?? 0), -1) + 1;

  const { data, error } = await supabaseAdmin
    .from("idea_columns")
    .insert({
      user_id: userId,
      name: name.trim(),
      display_order: nextOrder,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateIdeaColumn(
  userId: string,
  id: string,
  patch: TablesUpdate<"idea_columns">,
) {
  const { data, error } = await supabaseAdmin
    .from("idea_columns")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteIdeaColumn(userId: string, id: string) {
  const columns = await getIdeaColumns(userId);
  if (columns.length <= 1) {
    throw new Error("Keep at least one column on your board");
  }

  const { count, error: countError } = await supabaseAdmin
    .from("ideas")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("column_id", id)
    .neq("status", "promoted");

  if (countError) throw countError;
  if ((count ?? 0) > 0) {
    throw new Error("Move or delete ideas in this column first");
  }

  const { error } = await supabaseAdmin
    .from("idea_columns")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function assignIdeasToDefaultColumns(userId: string) {
  const columns = await ensureIdeaColumns(userId);
  const { data: ideas, error } = await supabaseAdmin
    .from("ideas")
    .select("id, status, column_id")
    .eq("user_id", userId)
    .is("column_id", null)
    .neq("status", "promoted");

  if (error) throw error;
  if (!ideas?.length) return;

  const statusToColumn: Record<string, string> = {
    saved: columns[0]?.id ?? "",
    exploring: columns[1]?.id ?? columns[0]?.id ?? "",
    archived: columns[2]?.id ?? columns[0]?.id ?? "",
  };

  for (const idea of ideas) {
    const columnId =
      statusToColumn[idea.status ?? "saved"] ?? columns[0]?.id ?? null;
    if (!columnId) continue;
    await supabaseAdmin
      .from("ideas")
      .update({ column_id: columnId })
      .eq("id", idea.id)
      .eq("user_id", userId);
  }
}

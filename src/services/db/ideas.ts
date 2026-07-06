import { supabaseAdmin } from "../../lib/supabase";
import type {
  Enums,
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";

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

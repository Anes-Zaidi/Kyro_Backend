import { supabaseAdmin } from "../../lib/supabase";
import type {
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";

type ProfileUpsert = TablesInsert<"profiles">;

export async function getProfile(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function upsertProfile(
  userId: string,
  patch: Omit<TablesUpdate<"profiles">, "id">,
) {
  const payload = {
    ...patch,
    id: userId,
    updated_at: new Date().toISOString(),
  } as ProfileUpsert;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getLifeAreas(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("life_areas")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function upsertLifeArea(
  userId: string,
  input: Omit<TablesInsert<"life_areas">, "user_id">,
) {
  const { data, error } = await supabaseAdmin
    .from("life_areas")
    .upsert({ ...input, user_id: userId }, { onConflict: "id" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteLifeArea(userId: string, id: string) {
  const { error } = await supabaseAdmin
    .from("life_areas")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw error;
  return { id };
}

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
  const updated_at = new Date().toISOString();
  const existing = await getProfile(userId);

  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .update({ ...patch, updated_at })
      .eq("id", userId)
      .select("*")
      .single();

    if (error) throw error;
    return data;
  }

  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.getUserById(userId);
  if (authError) throw authError;

  const meta = authData.user?.user_metadata ?? {};
  const first_name =
    (typeof patch.first_name === "string" && patch.first_name.trim()) ||
    (typeof meta.first_name === "string" && meta.first_name.trim()) ||
    "User";

  const payload = {
    ...patch,
    id: userId,
    first_name,
    updated_at,
  } as ProfileUpsert;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .insert(payload)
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
  const { error: clearError } = await supabaseAdmin
    .from("goals")
    .update({ life_area_id: null, updated_at: new Date().toISOString() })
    .eq("life_area_id", id)
    .eq("user_id", userId);

  if (clearError) throw clearError;

  const { error } = await supabaseAdmin
    .from("life_areas")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw error;
  return { id };
}

import { supabaseAdmin } from "../../lib/supabase";
import type {
  Enums,
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";

/** All reminders for a user, newest activity first — powers the /tasks view. */
export async function getAllReminders(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .order("remind_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function updateReminder(
  userId: string,
  id: string,
  patch: TablesUpdate<"reminders">,
) {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getPendingReminders(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .in("status", ["pending", "snoozed"])
    .order("remind_at", { ascending: true, nullsFirst: false });

  if (error) throw error;
  return data ?? [];
}

export async function createReminder(
  userId: string,
  input: Omit<TablesInsert<"reminders">, "user_id">,
) {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateReminderStatus(
  userId: string,
  id: string,
  status: Enums<"reminder_status">,
) {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

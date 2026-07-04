import { supabaseAdmin } from "../../lib/supabase";
import type { TablesInsert, TablesUpdate } from "../../types/database.types";
import { dayBoundsForDate, weekBounds } from "../../lib/dates";

export async function getWeekEvents(userId: string, weekStart?: string) {
  const { start, end } = weekBounds(weekStart);

  const { data, error } = await supabaseAdmin
    .from("calendar_events")
    .select("*")
    .eq("user_id", userId)
    .lt("start_at", end)
    .gt("end_at", start)
    .order("start_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function getDayEvents(
  userId: string,
  dateStr: string,
  timezone?: string | null,
) {
  const { start, end } = dayBoundsForDate(dateStr, timezone);

  const { data, error } = await supabaseAdmin
    .from("calendar_events")
    .select("*")
    .eq("user_id", userId)
    .lt("start_at", end)
    .gt("end_at", start)
    .order("start_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createCalendarEvent(
  userId: string,
  input: Omit<TablesInsert<"calendar_events">, "user_id">,
) {
  const { data, error } = await supabaseAdmin
    .from("calendar_events")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateCalendarEvent(
  userId: string,
  id: string,
  patch: TablesUpdate<"calendar_events">,
) {
  const { data, error } = await supabaseAdmin
    .from("calendar_events")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export type PlannerEventTimeAssignment = {
  calendar_event_id: string;
  start_at: string;
  end_at: string;
};

/** Applies planner-chosen times to former all-day calendar events. */
export async function applyPlannerTimesToEvents(
  userId: string,
  assignments: PlannerEventTimeAssignment[],
) {
  const updated = [];
  for (const a of assignments) {
    const event = await updateCalendarEvent(userId, a.calendar_event_id, {
      is_all_day: false,
      start_at: a.start_at,
      end_at: a.end_at,
    });
    updated.push(event);
  }
  return updated;
}

/** Deletes a Google-synced row by external_id. */
export async function deleteCalendarEventByExternalId(
  userId: string,
  externalId: string,
) {
  const { data: row } = await supabaseAdmin
    .from("calendar_events")
    .select("id")
    .eq("user_id", userId)
    .eq("external_id", externalId)
    .maybeSingle();

  if (!row) return false;

  await supabaseAdmin
    .from("schedule_items")
    .update({ calendar_event_id: null })
    .eq("user_id", userId)
    .eq("calendar_event_id", row.id);

  const { error } = await supabaseAdmin
    .from("calendar_events")
    .delete()
    .eq("id", row.id)
    .eq("user_id", userId);

  if (error) throw error;
  return true;
}

/**
 * Removes synced calendar rows in a window whose external_id is no longer
 * present in Google. Kyro-native rows (external_id null) are never touched.
 */
export async function deleteSyncedCalendarEventsInWindow(
  userId: string,
  windowStart: string,
  windowEnd: string,
  activeExternalIds: Set<string>,
): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("calendar_events")
    .select("id, external_id")
    .eq("user_id", userId)
    .not("external_id", "is", null)
    .lt("start_at", windowEnd)
    .gt("end_at", windowStart);

  if (error) throw error;

  const toDelete = (data ?? []).filter(
    (row) => row.external_id && !activeExternalIds.has(row.external_id),
  );
  if (toDelete.length === 0) return 0;

  const ids = toDelete.map((row) => row.id);

  await supabaseAdmin
    .from("schedule_items")
    .update({ calendar_event_id: null })
    .eq("user_id", userId)
    .in("calendar_event_id", ids);

  const { error: deleteError } = await supabaseAdmin
    .from("calendar_events")
    .delete()
    .eq("user_id", userId)
    .in("id", ids);

  if (deleteError) throw deleteError;
  return ids.length;
}

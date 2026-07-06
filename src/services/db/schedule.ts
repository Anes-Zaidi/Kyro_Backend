import { supabaseAdmin } from "../../lib/supabase";
import type {
  Enums,
  TablesInsert,
  TablesUpdate,
} from "../../types/database.types";
import {
  dayBoundsForDate,
  partitionScheduleByNow,
  weekBounds,
  type ScheduleSliceItem,
} from "../../lib/dates";
import { validateSchedulePatch } from "../../lib/schedule-patch";
import { deleteExportedItem } from "../integrations/google-calendar";

export async function getTodaySchedule(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
) {
  const { start, end } = dayBoundsForDate(dateStr, timezone);

  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", start)
    .lte("start_at", end)
    .order("start_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function getWeekSchedule(userId: string, weekStart?: string) {
  const { start, end } = weekBounds(weekStart);

  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", start)
    .lt("start_at", end)
    .order("start_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

/** Replaces a day's non-locked schedule with a freshly planned set. */
export async function upsertScheduleItems(
  userId: string,
  items: Omit<TablesInsert<"schedule_items">, "user_id">[],
  dateStr?: string,
  timezone?: string | null,
) {
  const { start, end } = dayBoundsForDate(dateStr, timezone);

  const { data: toRemove, error: selectError } = await supabaseAdmin
    .from("schedule_items")
    .select("id, google_event_id")
    .eq("user_id", userId)
    .eq("locked", false)
    .gte("start_at", start)
    .lte("start_at", end);

  if (selectError) throw selectError;

  for (const row of toRemove ?? []) {
    if (row.google_event_id) {
      await deleteExportedItem(userId, row.id).catch((err) =>
        console.error("[schedule] gcal cleanup before replan failed:", err),
      );
    }
  }

  const { error: deleteError } = await supabaseAdmin
    .from("schedule_items")
    .delete()
    .eq("user_id", userId)
    .eq("locked", false)
    .gte("start_at", start)
    .lte("start_at", end);

  if (deleteError) throw deleteError;

  if (items.length === 0) return [];

  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .insert(items.map((item) => ({ ...item, user_id: userId })))
    .select("*");

  if (error) throw error;
  return data ?? [];
}

export async function getScheduleItem(userId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function patchScheduleItem(
  userId: string,
  id: string,
  patch: Pick<TablesUpdate<"schedule_items">, "title" | "start_at" | "end_at">,
) {
  const existing = await getScheduleItem(userId, id);
  if (!existing) {
    const err = new Error("Schedule item not found");
    (err as Error & { status?: number }).status = 404;
    throw err;
  }

  validateSchedulePatch(existing, patch);

  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateScheduleItemStatus(
  userId: string,
  id: string,
  status: Enums<"schedule_item_status">,
) {
  const { data, error } = await supabaseAdmin
    .from("schedule_items")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/** Cancels schedule items and removes linked Google events (best-effort). */
export async function cancelScheduleItems(userId: string, ids: string[]) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (uniqueIds.length === 0) return [];

  const cancelled: Awaited<ReturnType<typeof updateScheduleItemStatus>>[] = [];

  for (const id of uniqueIds) {
    await deleteExportedItem(userId, id).catch((err) =>
      console.error("[schedule] gcal delete on cancel failed:", err),
    );
    const item = await updateScheduleItemStatus(userId, id, "cancelled");
    cancelled.push(item);
  }

  return cancelled;
}

/** Resolves schedule item ids from explicit ids or fuzzy title match on today's schedule. */
export async function resolveScheduleItemIdsForLabel(
  userId: string,
  label: string,
  explicitIds: string[] | undefined,
  dateStr?: string,
  timezone?: string | null,
): Promise<string[]> {
  if (explicitIds && explicitIds.length > 0) {
    return explicitIds;
  }

  const schedule = await getTodaySchedule(userId, dateStr, timezone);
  const needle = label.trim().toLowerCase();
  return schedule
    .filter(
      (item) =>
        item.status === "scheduled" &&
        item.title.toLowerCase().includes(needle),
    )
    .map((item) => item.id);
}

/** Returns scheduled items on today's plan that have already ended. */
export function resolvePastScheduleItems<T extends ScheduleSliceItem>(
  schedule: T[],
  nowIso: string,
): T[] {
  return partitionScheduleByNow(schedule, nowIso).schedulePast;
}

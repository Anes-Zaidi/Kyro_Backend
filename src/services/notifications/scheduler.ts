import { supabaseAdmin } from "../../lib/supabase";
import { subtractMinutesFromTime, localDateKey, addDays } from "../../lib/dates";
import { isEmailConfigured } from "./email";
import { isPushConfigured } from "./push";
import { deliverNotification } from "./dispatch";
import { runPlanningForUser } from "../ai/run-planning";
import { generateReflectionPrompt } from "../ai/reflection";
import { upsertAgentOutput } from "../db/agent_outputs";
import { getLatestPlanningRunByTrigger } from "../db/planning";
import { refreshCalendarIfStale } from "../integrations/google-calendar";

const TICK_MS = 60_000;
const digestsSentToday = new Set<string>();
const deadlinesSentToday = new Set<string>();
const planningSentToday = new Set<string>();
const eveningReflectionSentToday = new Set<string>();
const DEADLINE_WINDOW_MS = 24 * 60 * 60 * 1000;
const CALENDAR_SYNC_PER_TICK = 5;

let started = false;

export function startScheduler() {
  if (started) return;
  started = true;

  if (!isEmailConfigured() && !isPushConfigured()) {
    console.warn(
      "[scheduler] No notification channels configured (Resend / VAPID). Push/email notifications idle.",
    );
  }

  console.log("[scheduler] started (60s tick)");
  setTimeout(() => void tick(), 5_000);
  setInterval(() => void tick(), TICK_MS);
}

async function tick() {
  try {
    await processDueReminders();
    await processScheduledPlanning();
    await processStaleCalendarImports();
    await processDailyDigests();
    await processEveningReflection();
    await processDeadlines();
  } catch (err) {
    console.error("[scheduler] tick error:", err);
  }
}

async function processDueReminders() {
  if (!isEmailConfigured() && !isPushConfigured()) return;

  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .select("id, user_id, content, remind_at")
    .eq("status", "pending")
    .not("remind_at", "is", null)
    .lte("remind_at", nowIso)
    .limit(100);

  if (error) throw error;
  if (!data || data.length === 0) return;

  for (const reminder of data) {
    try {
      await deliverNotification(reminder.user_id, "reminder", {
        title: reminder.content,
      });

      const { error: updateErr } = await supabaseAdmin
        .from("reminders")
        .update({ status: "completed", updated_at: new Date().toISOString() })
        .eq("id", reminder.id)
        .eq("status", "pending");

      if (updateErr) {
        console.error(
          "[scheduler] failed to mark reminder completed",
          reminder.id,
          updateErr,
        );
      }
    } catch (err) {
      console.error("[scheduler] reminder delivery failed", reminder.id, err);
    }
  }
}

function localHhMm(timezone: string | null): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone ?? "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

function localWeekday(timezone: string | null): number {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone ?? "UTC",
    weekday: "short",
  }).format(new Date());
  const map: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  return map[label.slice(0, 3)] ?? 0;
}

function eveningTriggerTime(profile: {
  preferred_work_end: string | null;
  sleep_time: string | null;
}): string | null {
  const workEnd = profile.preferred_work_end?.slice(0, 5);
  if (workEnd) return workEnd;
  const sleep = profile.sleep_time?.slice(0, 5);
  if (sleep) return subtractMinutesFromTime(sleep, 120);
  return null;
}

async function processScheduledPlanning() {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select(
      "id, sleep_time, timezone, planning_mode, weekly_plan_day",
    )
    .not("sleep_time", "is", null);

  if (error) throw error;
  if (!data) return;

  for (const profile of data) {
    const sleep = profile.sleep_time?.slice(0, 5);
    if (!sleep) continue;

    const planTime = subtractMinutesFromTime(sleep, 60);
    if (localHhMm(profile.timezone) !== planTime) continue;

    const mode = profile.planning_mode ?? "weekly";
    if (mode === "weekly" || mode === "biweekly") {
      const day = profile.weekly_plan_day;
      if (day == null || localWeekday(profile.timezone) !== day) continue;

      if (mode === "biweekly") {
        const due = await isBiweeklyDue(profile.id, profile.timezone);
        if (!due) continue;
      }
    }

    const dateKey = localDateKey(profile.timezone);
    const dedupeKey = `${profile.id}:plan:${dateKey}:${mode}`;
    if (planningSentToday.has(dedupeKey)) continue;
    planningSentToday.add(dedupeKey);

    void runPlanningForUser(profile.id, { immediate: false }).catch((err) =>
      console.error("[scheduler] planning failed for", profile.id, err),
    );
  }
}

async function isBiweeklyDue(
  userId: string,
  timezone: string | null,
): Promise<boolean> {
  const last = await getLatestPlanningRunByTrigger(
    userId,
    "scheduled_biweekly",
  );
  if (!last?.created_at) return true;

  const today = localDateKey(timezone);
  const lastDate = localDateKey(timezone, new Date(last.created_at));
  // Due when at least 14 local days have passed since the last biweekly run
  return today >= addDays(lastDate, 14);
}

async function processStaleCalendarImports() {
  const { data, error } = await supabaseAdmin
    .from("oauth_connections")
    .select("user_id")
    .eq("provider", "google_calendar")
    .eq("needs_reauth", false)
    .limit(CALENDAR_SYNC_PER_TICK * 3);

  if (error) throw error;
  if (!data?.length) return;

  let ran = 0;
  for (const row of data) {
    if (ran >= CALENDAR_SYNC_PER_TICK) break;
    try {
      const result = await refreshCalendarIfStale(row.user_id);
      if (result.ran) ran += 1;
    } catch (err) {
      console.error(
        "[scheduler] calendar refresh failed for",
        row.user_id,
        err,
      );
    }
  }
}

async function processDailyDigests() {
  if (!isEmailConfigured() && !isPushConfigured()) return;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, first_name, wake_up_time, timezone")
    .not("wake_up_time", "is", null);

  if (error) throw error;
  if (!data) return;

  for (const profile of data) {
    const wake = profile.wake_up_time?.slice(0, 5);
    if (!wake) continue;
    if (localHhMm(profile.timezone) !== wake) continue;

    const key = `${profile.id}:${localDateKey(profile.timezone)}`;
    if (digestsSentToday.has(key)) continue;
    digestsSentToday.add(key);

    const name = profile.first_name ? `Good morning, ${profile.first_name}.` : "Good morning.";
    await deliverNotification(profile.id, "daily_digest", {
      detail: `${name} Your day is ready in Kyro.`,
    });
  }
}

async function processEveningReflection() {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, timezone, preferred_work_end, sleep_time, first_name")
    .not("sleep_time", "is", null);

  if (error) throw error;
  if (!data) return;

  for (const profile of data) {
    const trigger = eveningTriggerTime(profile);
    if (!trigger || localHhMm(profile.timezone) !== trigger) continue;

    const dateKey = localDateKey(profile.timezone);
    const dedupeKey = `${profile.id}:evening:${dateKey}`;
    if (eveningReflectionSentToday.has(dedupeKey)) continue;
    eveningReflectionSentToday.add(dedupeKey);

    const prompt = await generateReflectionPrompt(profile.id, dateKey);

    await upsertAgentOutput(profile.id, dateKey, "evening", {
      reflectionPrompt: prompt,
    });

    if (isEmailConfigured() || isPushConfigured()) {
      await deliverNotification(profile.id, "evening_reflection", {
        detail: "How did today feel? Your journal is open in Kyro.",
      });
    }
  }
}

async function processDeadlines() {
  if (!isEmailConfigured() && !isPushConfigured()) return;

  const now = Date.now();
  const windowEnd = new Date(now + DEADLINE_WINDOW_MS).toISOString();

  const { data: tasks, error: taskErr } = await supabaseAdmin
    .from("tasks")
    .select("id, title, deadline, milestones!inner(goals!inner(user_id))")
    .in("status", ["pending", "scheduled", "in_progress"])
    .not("deadline", "is", null)
    .gte("deadline", new Date(now).toISOString())
    .lte("deadline", windowEnd)
    .limit(100);

  if (taskErr) throw taskErr;

  for (const task of tasks ?? []) {
    const userId = (task.milestones as { goals: { user_id: string } }).goals.user_id;
    const dateKey = task.deadline!.slice(0, 10);
    const dedupeKey = `${userId}:task:${task.id}:${dateKey}`;
    if (deadlinesSentToday.has(dedupeKey)) continue;
    deadlinesSentToday.add(dedupeKey);

    await deliverNotification(userId, "deadline", {
      title: task.title,
      detail: `Due ${new Date(task.deadline!).toLocaleString()}`,
    });
  }

  const { data: reminders, error: remErr } = await supabaseAdmin
    .from("reminders")
    .select("id, user_id, content, remind_at")
    .eq("status", "pending")
    .not("remind_at", "is", null)
    .gte("remind_at", new Date(now).toISOString())
    .lte("remind_at", windowEnd)
    .limit(100);

  if (remErr) throw remErr;

  for (const reminder of reminders ?? []) {
    const dateKey = reminder.remind_at!.slice(0, 10);
    const dedupeKey = `${reminder.user_id}:reminder:${reminder.id}:${dateKey}`;
    if (deadlinesSentToday.has(dedupeKey)) continue;
    deadlinesSentToday.add(dedupeKey);

    await deliverNotification(reminder.user_id, "deadline", {
      title: reminder.content,
      detail: `Due ${new Date(reminder.remind_at!).toLocaleString()}`,
    });
  }
}

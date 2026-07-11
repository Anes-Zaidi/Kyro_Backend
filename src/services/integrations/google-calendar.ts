import { google } from "googleapis";
import { z } from "zod";

// Use googleapis' own OAuth2 instance type to avoid clashing with the second
// copy of google-auth-library that googleapis-common pulls in.
type GoogleAuthClient = InstanceType<typeof google.auth.OAuth2>;
import { encrypt, decrypt } from "../../lib/crypto";
import {
  getConnection,
  updateConnection,
  upsertConnection,
} from "../db/oauth";
import { supabaseAdmin } from "../../lib/supabase";
import { weekBounds, localDateKey, addDays } from "../../lib/dates";
import { getWeekSchedule } from "../db/schedule";
import {
  deleteCalendarEventByExternalId,
  deleteSyncedCalendarEventsInWindow,
} from "../db/calendar";
import type { Tables, Json } from "../../types/database.types";
import { buildGoogleEventBody } from "../../lib/google-event-body";
import { trackServerEvent } from "../analytics/posthog";

const SCOPE = "https://www.googleapis.com/auth/calendar";
const PROVIDER = "google_calendar" as const;

/** Thrown when the connection is revoked / missing and the user must reconnect. */
export class ReauthRequired extends Error {
  constructor(message = "Google Calendar connection requires re-authentication") {
    super(message);
    this.name = "ReauthRequired";
  }
}

const MetadataSchema = z
  .object({
    calendarId: z.string().optional(),
    syncToken: z.string().optional(),
  })
  .passthrough();

type GoogleCalendarMeta = z.infer<typeof MetadataSchema>;

export function isGoogleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REDIRECT_URI,
  );
}

function makeOAuthClient(): GoogleAuthClient {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI,
  );
}

export function getAuthUrl(state: string): string {
  const client = makeOAuthClient();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [SCOPE],
    state,
  });
}

function parseMeta(raw: Json | null | undefined): GoogleCalendarMeta {
  if (!raw) return {};
  const result = MetadataSchema.safeParse(raw);
  return result.success ? result.data : {};
}

export async function exchangeCode(userId: string, code: string) {
  const client = makeOAuthClient();
  const { tokens } = await client.getToken(code);

  if (!tokens.access_token) {
    throw new Error("Google did not return an access token");
  }

  await upsertConnection(userId, PROVIDER, {
    access_token: encrypt(tokens.access_token),
    refresh_token: tokens.refresh_token
      ? encrypt(tokens.refresh_token)
      : undefined,
    expires_at: tokens.expiry_date
      ? new Date(tokens.expiry_date).toISOString()
      : null,
    scope: tokens.scope ?? SCOPE,
    needs_reauth: false,
    last_sync_error: null,
  });
}

/**
 * Central gatekeeper for all Google API calls. Loads the stored connection,
 * refreshes the access token when it's near expiry, re-encrypts and persists
 * rotated tokens, and flips needs_reauth on unrecoverable failures.
 */
export async function getClient(userId: string): Promise<GoogleAuthClient> {
  const conn = await getConnection(userId, PROVIDER);
  if (!conn || !conn.access_token) throw new ReauthRequired();
  if (conn.needs_reauth) throw new ReauthRequired();

  const client = makeOAuthClient();
  const refreshToken = conn.refresh_token ? decrypt(conn.refresh_token) : undefined;
  client.setCredentials({
    access_token: decrypt(conn.access_token),
    refresh_token: refreshToken,
    expiry_date: conn.expires_at ? Date.parse(conn.expires_at) : undefined,
  });

  // Persist any tokens Google rotates during use.
  client.on("tokens", (tokens) => {
    void persistRotatedTokens(userId, tokens.access_token, tokens.refresh_token, tokens.expiry_date);
  });

  const expiresSoon =
    !conn.expires_at || Date.parse(conn.expires_at) <= Date.now() + 60_000;

  if (expiresSoon) {
    if (!refreshToken) {
      await markReauth(userId, "No refresh token on file");
      throw new ReauthRequired();
    }
    try {
      const { credentials } = await client.refreshAccessToken();
      await persistRotatedTokens(
        userId,
        credentials.access_token,
        credentials.refresh_token,
        credentials.expiry_date,
      );
    } catch (err) {
      await markReauth(userId, err instanceof Error ? err.message : String(err));
      throw new ReauthRequired();
    }
  }

  return client;
}

async function persistRotatedTokens(
  userId: string,
  accessToken?: string | null,
  refreshToken?: string | null,
  expiryDate?: number | null,
) {
  const patch: Record<string, unknown> = { needs_reauth: false, last_sync_error: null };
  if (accessToken) patch.access_token = encrypt(accessToken);
  if (refreshToken) patch.refresh_token = encrypt(refreshToken);
  if (expiryDate) patch.expires_at = new Date(expiryDate).toISOString();
  try {
    await updateConnection(userId, PROVIDER, patch);
  } catch (err) {
    console.error("[gcal] failed to persist rotated tokens:", err);
  }
}

async function markReauth(userId: string, message: string) {
  try {
    await updateConnection(userId, PROVIDER, {
      needs_reauth: true,
      last_sync_error: message,
    });
  } catch (err) {
    console.error("[gcal] failed to mark reauth:", err);
  }
}

async function saveMeta(userId: string, meta: GoogleCalendarMeta) {
  await updateConnection(userId, PROVIDER, { metadata: meta as unknown as Json });
}

export type GoogleExportResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
};

export type GoogleSyncStatus = "ok" | "skipped" | "failed";

/** Maps export result to API google_sync field. */
export function toGoogleSyncStatus(result: GoogleExportResult): GoogleSyncStatus {
  if (result.ok) return "ok";
  if (result.skipped) return "skipped";
  return "failed";
}

async function resolveCalendarId(userId: string) {
  const conn = await getConnection(userId, PROVIDER);
  const meta = parseMeta(conn?.metadata ?? null);
  return meta.calendarId ?? "primary";
}

/** Imports events from the user's primary Google calendar into calendar_events. */
export async function importEvents(userId: string, weekStart?: string) {
  let client: GoogleAuthClient;
  try {
    client = await getClient(userId);
  } catch (err) {
    if (err instanceof ReauthRequired) {
      await updateConnection(userId, PROVIDER, {
        last_sync_at: new Date().toISOString(),
        last_sync_error: "Google Calendar connection requires re-authentication",
      }).catch(() => undefined);
      return { imported: 0, exported: 0, removed: 0, failed: 0, needsReauth: true };
    }
    throw err;
  }

  const calendar = google.calendar({ version: "v3", auth: client });
  const { start, end } = weekBounds(weekStart);
  const conn = await getConnection(userId, PROVIDER);
  const meta = parseMeta(conn?.metadata ?? null);

  let imported = 0;
  let removed = 0;
  const activeExternalIds = new Set<string>();

  try {
    const { data } = await calendar.events.list({
      calendarId: meta.calendarId ?? "primary",
      timeMin: start,
      timeMax: end,
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    });

    for (const ev of data.items ?? []) {
      if (!ev.id) continue;

      if (ev.status === "cancelled") {
        if (await deleteCalendarEventByExternalId(userId, ev.id)) {
          removed += 1;
        }
        continue;
      }

      activeExternalIds.add(ev.id);
      const startAt = ev.start?.dateTime ?? ev.start?.date;
      const endAt = ev.end?.dateTime ?? ev.end?.date;
      if (!startAt || !endAt) continue;

      const isAllDay = Boolean(ev.start?.date);
      const startIso = isAllDay
        ? `${ev.start!.date}T12:00:00.000Z`
        : new Date(startAt).toISOString();
      const endIso = isAllDay
        ? `${ev.end!.date}T12:00:00.000Z`
        : new Date(endAt).toISOString();

      const row = {
        user_id: userId,
        title: ev.summary ?? "(no title)",
        description: ev.description ?? null,
        start_at: startIso,
        end_at: endIso,
        location: ev.location ?? null,
        is_all_day: isAllDay,
        event_type: "other" as const,
        external_id: ev.id,
      };

      const { data: existing } = await supabaseAdmin
        .from("calendar_events")
        .select("id")
        .eq("user_id", userId)
        .eq("external_id", ev.id)
        .maybeSingle();

      if (existing) {
        await supabaseAdmin
          .from("calendar_events")
          .update(row)
          .eq("id", existing.id)
          .eq("user_id", userId);
      } else {
        const { error } = await supabaseAdmin.from("calendar_events").insert(row);
        if (error) {
          console.error("[gcal] import insert failed:", ev.id, error.message);
        } else {
          imported += 1;
        }
      }
    }

    removed += await deleteSyncedCalendarEventsInWindow(
      userId,
      start,
      end,
      activeExternalIds,
    );

    await saveMeta(userId, { ...meta, calendarId: meta.calendarId ?? "primary" });
    await updateConnection(userId, PROVIDER, {
      last_sync_at: new Date().toISOString(),
      last_sync_error: null,
    });
    return { imported, exported: 0, removed, failed: 0, needsReauth: false };
  } catch (err) {
    await updateConnection(userId, PROVIDER, {
      last_sync_at: new Date().toISOString(),
      last_sync_error: err instanceof Error ? err.message : String(err),
    });
    return { imported, exported: 0, removed, failed: 0, needsReauth: false };
  }
}

/** Pushes a Kyro schedule item to Google Calendar (create or patch). */
export async function exportScheduleItem(
  userId: string,
  item: Tables<"schedule_items">,
  timezone?: string | null,
): Promise<GoogleExportResult> {
  let client: GoogleAuthClient;
  try {
    client = await getClient(userId);
  } catch (err) {
    if (err instanceof ReauthRequired) {
      console.warn("[gcal] export skipped — reauth required");
      return { ok: false, skipped: true, error: "reauth required" };
    }
    throw err;
  }

  const calendar = google.calendar({ version: "v3", auth: client });
  const calendarId = await resolveCalendarId(userId);
  const body = buildGoogleEventBody(
    item.title,
    item.description,
    item.start_at,
    item.end_at,
    timezone,
  );

  try {
    if (item.google_event_id) {
      await calendar.events.patch({
        calendarId,
        eventId: item.google_event_id,
        requestBody: body,
      });
    } else {
      const { data } = await calendar.events.insert({
        calendarId,
        requestBody: body,
      });
      if (data.id) {
        await supabaseAdmin
          .from("schedule_items")
          .update({ google_event_id: data.id })
          .eq("id", item.id)
          .eq("user_id", userId);
      }
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[gcal] export failed for item", item.id, err);
    return { ok: false, error: message };
  }
}

/** Patches an imported calendar_events row on Google via external_id. */
export async function exportCalendarEvent(
  userId: string,
  event: Pick<
    Tables<"calendar_events">,
    "id" | "title" | "description" | "start_at" | "end_at" | "external_id" | "is_all_day"
  >,
  timezone?: string | null,
): Promise<GoogleExportResult> {
  if (!event.external_id) {
    return { ok: false, skipped: true, error: "no external_id" };
  }

  let client: GoogleAuthClient;
  try {
    client = await getClient(userId);
  } catch (err) {
    if (err instanceof ReauthRequired) {
      console.warn("[gcal] calendar export skipped — reauth required");
      return { ok: false, skipped: true, error: "reauth required" };
    }
    throw err;
  }

  const calendar = google.calendar({ version: "v3", auth: client });
  const calendarId = await resolveCalendarId(userId);

  const body = event.is_all_day
    ? {
        summary: event.title,
        description: event.description ?? undefined,
        start: { date: event.start_at.slice(0, 10) },
        end: { date: event.end_at.slice(0, 10) },
      }
    : buildGoogleEventBody(
        event.title,
        event.description,
        event.start_at,
        event.end_at,
        timezone,
      );

  try {
    await calendar.events.patch({
      calendarId,
      eventId: event.external_id,
      requestBody: body,
    });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[gcal] calendar export failed for event", event.id, err);
    return { ok: false, error: message };
  }
}

export async function exportScheduleItems(
  userId: string,
  items: Tables<"schedule_items">[],
  timezone?: string | null,
): Promise<{ exported: number; failed: number; skipped: boolean }> {
  if (!(await hasHealthyConnection(userId))) {
    return { exported: 0, failed: 0, skipped: true };
  }

  let exported = 0;
  let failed = 0;

  const results = await Promise.allSettled(
    items.map((item) => exportScheduleItem(userId, item, timezone)),
  );

  for (const result of results) {
    if (result.status === "rejected") {
      failed += 1;
      continue;
    }
    if (result.value.ok) exported += 1;
    else if (!result.value.skipped) failed += 1;
  }

  return { exported, failed, skipped: false };
}

/** Push schedule item to Google when connected; used after manual PATCH. */
export async function pushScheduleToGoogle(
  userId: string,
  item: Tables<"schedule_items">,
  timezone?: string | null,
): Promise<GoogleSyncStatus> {
  if (!(await hasHealthyConnection(userId))) return "skipped";
  return toGoogleSyncStatus(await exportScheduleItem(userId, item, timezone));
}

/** Push calendar event to Google when connected; used after manual PATCH. */
export async function pushCalendarEventToGoogle(
  userId: string,
  event: Tables<"calendar_events">,
  timezone?: string | null,
): Promise<GoogleSyncStatus> {
  if (!(await hasHealthyConnection(userId))) return "skipped";
  return toGoogleSyncStatus(await exportCalendarEvent(userId, event, timezone));
}

/** Removes a previously-exported schedule item from Google Calendar. */
export async function deleteExportedItem(userId: string, scheduleItemId: string) {
  let client: GoogleAuthClient;
  try {
    client = await getClient(userId);
  } catch (err) {
    if (err instanceof ReauthRequired) return;
    throw err;
  }

  const { data: item } = await supabaseAdmin
    .from("schedule_items")
    .select("google_event_id")
    .eq("id", scheduleItemId)
    .eq("user_id", userId)
    .maybeSingle();

  const gcalId = item?.google_event_id;
  if (!gcalId) return;

  const conn = await getConnection(userId, PROVIDER);
  const meta = parseMeta(conn?.metadata ?? null);
  const calendarId = meta.calendarId ?? "primary";

  const calendar = google.calendar({ version: "v3", auth: client });
  try {
    await calendar.events.delete({ calendarId, eventId: gcalId });
    await supabaseAdmin
      .from("schedule_items")
      .update({ google_event_id: null })
      .eq("id", scheduleItemId)
      .eq("user_id", userId);
  } catch (err) {
    console.error("[gcal] delete failed:", err);
  }
}

/** Full week sync: import Google events, then export Kyro schedule items. */
export async function syncWeek(userId: string, weekStart?: string) {
  const importResult = await importEvents(userId, weekStart);
  if (importResult.needsReauth) {
    return { ...importResult, exported: 0, failed: 0 };
  }

  let exported = 0;
  let failed = 0;
  try {
    const items = await getWeekSchedule(userId, weekStart);
    const active = items.filter((item) => item.status !== "cancelled");
    const result = await exportScheduleItems(userId, active, undefined);
    exported = result.exported;
    failed = result.failed;
  } catch (err) {
    console.error("[gcal] week export failed:", err);
  }

  return { ...importResult, exported, failed };
}

const STALE_SYNC_MS = 20 * 60 * 1000;

function importedBucket(imported: number): "0" | "1" | "2-5" | "6+" {
  if (imported === 0) return "0";
  if (imported === 1) return "1";
  if (imported <= 5) return "2-5";
  return "6+";
}

/**
 * Import current (+ next) week from Google when last sync is older than 20 minutes.
 * Best-effort; safe to call from Today GET and the scheduler.
 */
export async function refreshCalendarIfStale(
  userId: string,
  options?: { maxAgeMs?: number },
): Promise<{ ran: boolean; imported?: number; removed?: number }> {
  if (!(await hasHealthyConnection(userId))) {
    trackServerEvent(userId, "server_gcal_sync", { ran: false });
    return { ran: false };
  }

  const conn = await getConnection(userId, PROVIDER);
  const maxAge = options?.maxAgeMs ?? STALE_SYNC_MS;
  if (conn?.last_sync_at) {
    const age = Date.now() - new Date(conn.last_sync_at).getTime();
    if (age < maxAge) {
      trackServerEvent(userId, "server_gcal_sync", { ran: false });
      return { ran: false };
    }
  }

  try {
    const profile = await supabaseAdmin
      .from("profiles")
      .select("timezone")
      .eq("id", userId)
      .maybeSingle();
    const tz = profile.data?.timezone ?? null;
    const today = localDateKey(tz);

    const first = await importEvents(userId, today);
    // Best-effort next week so horizon planning stays accurate
    try {
      await importEvents(userId, addDays(today, 7));
    } catch (err) {
      console.error("[gcal] next-week import failed:", err);
    }

    trackServerEvent(userId, "server_gcal_sync", {
      ran: true,
      imported_bucket: importedBucket(first.imported),
    });
    return {
      ran: true,
      imported: first.imported,
      removed: first.removed,
    };
  } catch (err) {
    trackServerEvent(userId, "server_gcal_sync", { ran: true });
    throw err;
  }
}

/** True if the user has a healthy google_calendar connection. */
export async function hasHealthyConnection(userId: string): Promise<boolean> {
  const conn = await getConnection(userId, PROVIDER);
  return Boolean(conn && !conn.needs_reauth && conn.access_token);
}

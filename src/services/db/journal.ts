import { supabaseAdmin } from "../../lib/supabase";
import { dayBoundsForDate, localDateKey } from "../../lib/dates";
import { decrypt, encrypt, isEncryptionConfigured } from "../../lib/crypto";
import type { Tables } from "../../types/database.types";
import { getProfile } from "./profile";

// Application-layer encryption for journal content/mood. Ciphertext is prefixed
// so we can transparently read legacy plaintext rows and degrade gracefully
// when no ENCRYPTION_KEY is configured (e.g. local dev).
const ENC_PREFIX = "enc:v1:";

function encField(value: string | null | undefined): string | null {
  if (value == null) return null;
  if (!isEncryptionConfigured()) return value;
  return ENC_PREFIX + encrypt(value);
}

function decField(value: string | null | undefined): string | null {
  if (value == null) return null;
  if (!value.startsWith(ENC_PREFIX)) return value; // legacy plaintext
  try {
    return decrypt(value.slice(ENC_PREFIX.length));
  } catch {
    return value;
  }
}

type JournalRow = Tables<"journal_entries">;

function decodeEntry(entry: JournalRow): JournalRow {
  return {
    ...entry,
    content: decField(entry.content) ?? "",
    mood: decField(entry.mood),
  };
}

export async function getTodayEntry(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
) {
  const { start, end } = dayBoundsForDate(dateStr, timezone);

  const { data, error } = await supabaseAdmin
    .from("journal_entries")
    .select("*")
    .eq("user_id", userId)
    .gte("created_at", start)
    .lte("created_at", end)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data ? decodeEntry(data) : data;
}

export async function getRecentEntries(userId: string, days = 30) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);

  const { data, error } = await supabaseAdmin
    .from("journal_entries")
    .select("*")
    .eq("user_id", userId)
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []).map(decodeEntry);
}

/** Upsert today's entry (one entry per user per day). */
export async function upsertEntry(
  userId: string,
  content: string,
  mood?: string | null,
) {
  const profile = await getProfile(userId);
  const dateStr = localDateKey(profile?.timezone);
  const tz = profile?.timezone ?? null;
  const existing = await getTodayEntry(userId, dateStr, tz);
  // existing.mood is already decrypted; fall back to it when caller omits mood.
  const finalMood = mood !== undefined ? mood : (existing?.mood ?? null);

  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("journal_entries")
      .update({
        content: encField(content) ?? "",
        mood: encField(finalMood),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) throw error;
    return decodeEntry(data);
  }

  const { data, error } = await supabaseAdmin
    .from("journal_entries")
    .insert({
      user_id: userId,
      content: encField(content) ?? "",
      mood: encField(finalMood),
    })
    .select("*")
    .single();

  if (error) throw error;
  return decodeEntry(data);
}

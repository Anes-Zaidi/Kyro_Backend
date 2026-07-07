import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Tables } from "../../types/database.types";

export type PushSubscriptionRow = Tables<"push_subscriptions">;
export type NotificationPreferenceRow = Tables<"notification_preferences">;

const CHANNELS: Enums<"notification_channel">[] = ["email", "push"];
const TRIGGERS: Enums<"notification_trigger">[] = [
  "reminder",
  "plan_ready",
  "deadline",
  "daily_digest",
  "evening_reflection",
];

/**
 * Inserts all 8 (channel × trigger) preference rows enabled by default.
 * Idempotent via the unique(user_id, channel, trigger_type) constraint.
 */
export async function seedNotificationPreferences(userId: string) {
  const rows = CHANNELS.flatMap((channel) =>
    TRIGGERS.map((trigger_type) => ({
      user_id: userId,
      channel,
      trigger_type,
      enabled: true,
    })),
  );

  const { error } = await supabaseAdmin
    .from("notification_preferences")
    .upsert(rows, {
      onConflict: "user_id,channel,trigger_type",
      ignoreDuplicates: true,
    });

  if (error) throw error;
}

export async function getNotificationPreferences(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("notification_preferences")
    .select("*")
    .eq("user_id", userId);

  if (error) throw error;
  return data ?? [];
}

export async function upsertPreference(
  userId: string,
  channel: Enums<"notification_channel">,
  triggerType: Enums<"notification_trigger">,
  enabled: boolean,
) {
  const { data, error } = await supabaseAdmin
    .from("notification_preferences")
    .upsert(
      {
        user_id: userId,
        channel,
        trigger_type: triggerType,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,channel,trigger_type" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/**
 * Opt-out check: a missing row means enabled (defensive — should not happen
 * post-seed). Only an explicit `enabled = false` row disables a channel.
 */
export async function isChannelEnabled(
  userId: string,
  channel: Enums<"notification_channel">,
  triggerType: Enums<"notification_trigger">,
): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("notification_preferences")
    .select("enabled")
    .eq("user_id", userId)
    .eq("channel", channel)
    .eq("trigger_type", triggerType)
    .maybeSingle();

  if (error) throw error;
  if (!data) return true;
  return data.enabled !== false;
}

export async function getPushSubscriptions(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("push_subscriptions")
    .select("*")
    .eq("user_id", userId);

  if (error) throw error;
  return data ?? [];
}

export async function upsertPushSubscription(
  userId: string,
  sub: { endpoint: string; p256dh: string; auth: string },
) {
  const { data, error } = await supabaseAdmin
    .from("push_subscriptions")
    .upsert(
      { user_id: userId, ...sub },
      { onConflict: "endpoint" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function removePushSubscription(userId: string, endpoint: string) {
  const { error } = await supabaseAdmin
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint);

  if (error) throw error;
}

export async function removePushSubscriptionByEndpoint(endpoint: string) {
  const { error } = await supabaseAdmin
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint);

  if (error) throw error;
}

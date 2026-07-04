import type { Enums } from "../../types/database.types";
import { supabaseAdmin } from "../../lib/supabase";
import { sendEmail, isEmailConfigured } from "./email";
import { sendPush, isPushConfigured } from "./push";
import { buildNotification } from "./templates";
import { getPushSubscriptions, isChannelEnabled } from "../db/notifications";

async function getUserEmail(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) return null;
  return data.user?.email ?? null;
}

/**
 * Sends a notification across every enabled channel for the given trigger.
 * Silently degrades when a channel isn't configured. Safe to call
 * fire-and-forget.
 */
export async function deliverNotification(
  userId: string,
  trigger: Enums<"notification_trigger">,
  input: { title?: string; detail?: string } = {},
): Promise<void> {
  const content = buildNotification({ trigger, ...input });

  if (isEmailConfigured() && (await isChannelEnabled(userId, "email", trigger))) {
    const email = await getUserEmail(userId);
    if (email) {
      await sendEmail(email, content.emailSubject, content.emailHtml);
    }
  }

  if (isPushConfigured() && (await isChannelEnabled(userId, "push", trigger))) {
    const subs = await getPushSubscriptions(userId);
    await Promise.all(subs.map((sub) => sendPush(sub, content.push)));
  }
}

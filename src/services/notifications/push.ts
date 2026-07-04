import webpush from "web-push";
import type { PushSubscriptionRow } from "../db/notifications";
import { removePushSubscriptionByEndpoint } from "../db/notifications";

let configured = false;

function ensureConfigured(): boolean {
  if (configured) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:hello@kyro.app";
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

export function isPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/**
 * Sends a web push notification. Automatically prunes subscriptions that the
 * push service reports as gone (404/410), so dead endpoints don't accumulate.
 */
export async function sendPush(
  subscription: PushSubscriptionRow,
  payload: PushPayload,
): Promise<boolean> {
  if (!ensureConfigured()) {
    console.warn("[push] VAPID not configured; skipping push");
    return false;
  }

  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
    );
    return true;
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode;
    if (statusCode === 404 || statusCode === 410) {
      await removePushSubscriptionByEndpoint(subscription.endpoint).catch(
        () => undefined,
      );
    } else {
      console.error("[push] send failed:", err);
    }
    return false;
  }
}

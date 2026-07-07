import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import { isPushConfigured } from "../services/notifications/push";
import { isEmailConfigured } from "../services/notifications/email";
import {
  getNotificationPreferences,
  getPushSubscriptions,
  removePushSubscription,
  seedNotificationPreferences,
  upsertPreference,
  upsertPushSubscription,
} from "../services/db/notifications";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const SubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const PreferenceSchema = z.object({
  channel: z.enum(["email", "push"]),
  trigger_type: z.enum([
    "reminder",
    "plan_ready",
    "deadline",
    "daily_digest",
    "evening_reflection",
  ]),
  enabled: z.boolean(),
});

// Public VAPID key + configured flags for the client to bootstrap push.
notificationsRouter.get(
  "/config",
  ah(async (_req, res) => {
    res.json({
      push_enabled: isPushConfigured(),
      email_enabled: isEmailConfigured(),
      vapid_public_key: process.env.VAPID_PUBLIC_KEY ?? null,
    });
  }),
);

notificationsRouter.get(
  "/preferences",
  ah(async (req, res) => {
    const userId = req.user!.id;
    // Ensure a full matrix exists for existing users created before seeding.
    await seedNotificationPreferences(userId);
    const preferences = await getNotificationPreferences(userId);
    res.json({ preferences });
  }),
);

notificationsRouter.put(
  "/preferences",
  ah(async (req, res) => {
    const parsed = PreferenceSchema.parse(req.body ?? {});
    const preference = await upsertPreference(
      req.user!.id,
      parsed.channel,
      parsed.trigger_type,
      parsed.enabled,
    );
    res.json({ preference });
  }),
);

notificationsRouter.get(
  "/subscriptions",
  ah(async (req, res) => {
    const subscriptions = await getPushSubscriptions(req.user!.id);
    res.json({ subscriptions });
  }),
);

notificationsRouter.post(
  "/subscribe",
  ah(async (req, res) => {
    const parsed = SubscribeSchema.parse(req.body ?? {});
    const subscription = await upsertPushSubscription(req.user!.id, {
      endpoint: parsed.endpoint,
      p256dh: parsed.keys.p256dh,
      auth: parsed.keys.auth,
    });
    res.status(201).json({ subscription });
  }),
);

notificationsRouter.delete(
  "/subscribe",
  ah(async (req, res) => {
    const endpoint = z.string().url().parse(req.body?.endpoint);
    await removePushSubscription(req.user!.id, endpoint);
    res.status(204).end();
  }),
);

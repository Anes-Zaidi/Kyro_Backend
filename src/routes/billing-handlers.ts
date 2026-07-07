import type { Request, Response } from "express";
import { z } from "zod";
import { getActiveBillingProvider, isBillingConfigured } from "../config/billing";
import { launchFreePeriod } from "../config/credits";
import { ah } from "../lib/asyncHandler";
import { logDebug, logError } from "../lib/logger";
import {
  getBillingProvider,
  getBillingProviderByName,
} from "../services/billing";
import {
  applySubscriptionUpdate,
  insertBillingEvent,
} from "../services/db/billing";
import { getProfile } from "../services/db/profile";
import { getCreditStatus } from "../services/credits";

const CheckoutSchema = z.object({
  interval: z.enum(["monthly", "annual"]).default("monthly"),
});

export async function billingWebhookHandler(req: Request, res: Response) {
  const providerName = String(req.params.provider ?? "");
  const activeProvider = getActiveBillingProvider();

  if (providerName !== activeProvider) {
    res.status(404).json({ error: "Unknown billing provider" });
    return;
  }

  if (!isBillingConfigured()) {
    res.status(503).json({ error: "Billing is not configured" });
    return;
  }

  try {
    const provider = getBillingProviderByName(providerName);
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body ?? {}));

    const result = await provider.verifyWebhook(rawBody, req.headers as Record<string, string | undefined>);
    if (!result) {
      res.status(400).json({ error: "Invalid webhook" });
      return;
    }

    const duplicate = await insertBillingEvent({
      provider: provider.name,
      externalEventId: result.eventId,
      eventType: result.eventType,
      userId: result.update?.userId ?? null,
      payload: { eventType: result.eventType },
    });

    if (!duplicate.duplicate && result.update) {
      await applySubscriptionUpdate(result.update);
    }

    logDebug("Billing webhook processed", {
      provider: provider.name,
      eventType: result.eventType,
      duplicate: duplicate.duplicate,
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    logError("Billing webhook failed", {
      provider: providerName,
      error: err instanceof Error ? err.message : err,
    });
    res.status(400).json({ error: "Webhook processing failed" });
  }
}

export const billingCheckoutHandler = ah(async (req, res) => {
  if (launchFreePeriod()) {
    res.status(403).json({ error: "Billing is not available during launch" });
    return;
  }

  if (!isBillingConfigured()) {
    res.status(503).json({ error: "Billing is not configured yet" });
    return;
  }

  const parsed = CheckoutSchema.parse(req.body ?? {});
  const user = req.user!;
  const email = user.email;
  if (!email) {
    res.status(400).json({ error: "Account email is required for checkout" });
    return;
  }

  const provider = getBillingProvider();
  const session = await provider.createCheckoutSession(
    user.id,
    email,
    parsed.interval,
  );

  res.json({ session });
});

export const billingPortalHandler = ah(async (req, res) => {
  if (launchFreePeriod()) {
    res.status(403).json({ error: "Billing is not available during launch" });
    return;
  }

  if (!isBillingConfigured()) {
    res.status(503).json({ error: "Billing is not configured yet" });
    return;
  }

  const profile = await getProfile(req.user!.id);
  if (!profile?.billing_customer_id) {
    res.status(400).json({ error: "No billing account found" });
    return;
  }

  const provider = getBillingProvider();
  const portal = await provider.createPortalSession(
    profile.billing_customer_id,
    profile.billing_subscription_id,
  );

  res.json(portal);
});

export const billingStatusHandler = ah(async (req, res) => {
  const profile = await getProfile(req.user!.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }

  res.json({
    tier: profile.subscription_tier,
    status: profile.subscription_status,
    trialEndsAt: profile.trial_ends_at,
    billingInterval: profile.billing_interval,
    provider: profile.billing_provider,
  });
});

export const billingCreditsHandler = ah(async (req, res) => {
  const credits = await getCreditStatus(req.user!.id);
  res.json({ credits });
});

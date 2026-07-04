import { Environment, EventName, Paddle } from "@paddle/paddle-node-sdk";
import type { Subscription } from "@paddle/paddle-node-sdk";
import {
  assertBillingConfigured,
  getBillingConfig,
  getPriceId,
  type BillingInterval,
} from "../../../config/billing";
import type {
  BillingProviderAdapter,
  CheckoutSession,
  SubscriptionUpdate,
  WebhookResult,
} from "../types";

function getPaddleClient(): Paddle {
  assertBillingConfigured();
  const { paddle, provider } = getBillingConfig();
  if (provider !== "paddle" || !paddle.apiKey) {
    throw new Error("Paddle is not configured");
  }
  return new Paddle(paddle.apiKey, {
    environment:
      paddle.environment === "production"
        ? Environment.production
        : Environment.sandbox,
  });
}

function mapInterval(subscription: Subscription): BillingInterval | null {
  const interval = subscription.billingCycle?.interval;
  if (interval === "month") return "monthly";
  if (interval === "year") return "annual";
  return null;
}

function mapSubscriptionToUpdate(
  subscription: Subscription,
): SubscriptionUpdate | null {
  const customData = subscription.customData as Record<string, unknown> | null;
  const userId =
    typeof customData?.user_id === "string" ? customData.user_id : null;
  if (!userId) return null;

  const priceId = subscription.items[0]?.price?.id ?? null;
  let tier: SubscriptionUpdate["tier"] = "free";
  let status: SubscriptionUpdate["status"] = "canceled";

  switch (subscription.status) {
    case "active":
      tier = "pro";
      status = "active";
      break;
    case "trialing":
      tier = "pro";
      status = "trialing";
      break;
    case "past_due":
      tier = "pro";
      status = "past_due";
      break;
    case "canceled":
    case "paused":
      tier = "free";
      status = "canceled";
      break;
    default:
      tier = "free";
      status = "canceled";
  }

  return {
    userId,
    tier,
    status,
    billingProvider: "paddle",
    billingCustomerId: subscription.customerId,
    billingSubscriptionId: subscription.id,
    billingPriceId: priceId,
    billingInterval: mapInterval(subscription),
    trialEndsAt: subscription.nextBilledAt ?? null,
  };
}

export const paddleProvider: BillingProviderAdapter = {
  name: "paddle",

  async createCheckoutSession(
    userId: string,
    email: string,
    interval: BillingInterval,
  ): Promise<CheckoutSession> {
    const config = getBillingConfig();
    if (!config.paddle.clientToken) {
      throw new Error("Paddle client token is not configured");
    }

    const priceId = getPriceId(interval);
    const successUrl = `${config.appUrl}/settings?checkout=success#plan`;

    return {
      provider: "paddle",
      clientConfig: {
        token: config.paddle.clientToken,
        environment: config.paddle.environment,
      },
      items: [{ priceId }],
      customData: { user_id: userId },
      customerEmail: email,
      successUrl,
    };
  },

  async createPortalSession(
    billingCustomerId: string,
    billingSubscriptionId: string | null,
  ): Promise<{ url: string }> {
    const paddle = getPaddleClient();
    const subscriptionIds = billingSubscriptionId ? [billingSubscriptionId] : [];
    const session = await paddle.customerPortalSessions.create(
      billingCustomerId,
      subscriptionIds,
    );
    const url = session?.urls?.general?.overview;
    if (!url) {
      throw new Error("Could not create customer portal session");
    }
    return { url };
  },

  async verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | undefined>,
  ): Promise<WebhookResult | null> {
    const config = getBillingConfig();
    if (!config.paddle.webhookSecret) {
      throw new Error("Paddle webhook secret is not configured");
    }

    const signature = headers["paddle-signature"];
    if (!signature) return null;

    const paddle = getPaddleClient();
    const event = await paddle.webhooks.unmarshal(
      rawBody.toString(),
      config.paddle.webhookSecret,
      signature,
    );

    const subscriptionEvents = new Set<string>([
      EventName.SubscriptionCreated,
      EventName.SubscriptionUpdated,
      EventName.SubscriptionActivated,
      EventName.SubscriptionTrialing,
      EventName.SubscriptionCanceled,
      EventName.SubscriptionPastDue,
      EventName.SubscriptionPaused,
      EventName.SubscriptionResumed,
    ]);

    if (!subscriptionEvents.has(event.eventType)) {
      return {
        eventId: event.eventId,
        eventType: event.eventType,
        update: null,
      };
    }

    const subscription = event.data as Subscription;
    return {
      eventId: event.eventId,
      eventType: event.eventType,
      update: mapSubscriptionToUpdate(subscription),
    };
  },
};

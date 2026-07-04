import type { BillingInterval, BillingProviderName } from "../../config/billing";

export type { BillingInterval, BillingProviderName };

export type CheckoutSession = {
  provider: BillingProviderName;
  clientConfig: Record<string, unknown>;
  items: { priceId: string }[];
  customData: { user_id: string };
  customerEmail: string;
  successUrl: string;
};

export type SubscriptionUpdate = {
  userId: string;
  tier: "free" | "pro";
  status: "active" | "trialing" | "canceled" | "past_due";
  billingProvider: BillingProviderName;
  billingCustomerId: string | null;
  billingSubscriptionId: string | null;
  billingPriceId: string | null;
  billingInterval: BillingInterval | null;
  trialEndsAt: string | null;
};

export type WebhookResult = {
  eventId: string;
  eventType: string;
  update: SubscriptionUpdate | null;
};

export interface BillingProviderAdapter {
  name: BillingProviderName;
  createCheckoutSession(
    userId: string,
    email: string,
    interval: BillingInterval,
  ): Promise<CheckoutSession>;
  createPortalSession(
    billingCustomerId: string,
    billingSubscriptionId: string | null,
  ): Promise<{ url: string }>;
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | undefined>,
  ): Promise<WebhookResult | null>;
}

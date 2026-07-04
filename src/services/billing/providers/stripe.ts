import type { BillingInterval } from "../../../config/billing";
import type {
  BillingProviderAdapter,
  CheckoutSession,
  WebhookResult,
} from "../types";

export const stripeProvider: BillingProviderAdapter = {
  name: "stripe",

  async createCheckoutSession(): Promise<CheckoutSession> {
    throw new Error("Stripe billing is not implemented yet");
  },

  async createPortalSession(): Promise<{ url: string }> {
    throw new Error("Stripe billing is not implemented yet");
  },

  async verifyWebhook(): Promise<WebhookResult | null> {
    throw new Error("Stripe billing is not implemented yet");
  },
};

export function assertStripeInterval(_interval: BillingInterval): void {
  // Reserved for Stripe adapter.
}

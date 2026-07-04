import { getActiveBillingProvider } from "../../config/billing";
import { paddleProvider } from "./providers/paddle";
import { stripeProvider } from "./providers/stripe";
import type { BillingProviderAdapter } from "./types";

export * from "./types";

export function getBillingProvider(): BillingProviderAdapter {
  const provider = getActiveBillingProvider();
  switch (provider) {
    case "paddle":
      return paddleProvider;
    case "stripe":
      return stripeProvider;
    default:
      throw new Error(`Unknown billing provider: ${provider}`);
  }
}

export function getBillingProviderByName(
  name: string,
): BillingProviderAdapter {
  switch (name) {
    case "paddle":
      return paddleProvider;
    case "stripe":
      return stripeProvider;
    default:
      throw new Error(`Unknown billing provider: ${name}`);
  }
}

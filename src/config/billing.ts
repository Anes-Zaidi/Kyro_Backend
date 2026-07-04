import type { Enums } from "../types/database.types";

export type BillingProviderName = Enums<"billing_provider">;
export type BillingInterval = "monthly" | "annual";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required billing env var: ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

export function getActiveBillingProvider(): BillingProviderName {
  const provider = (process.env.BILLING_PROVIDER ?? "paddle").trim() as BillingProviderName;
  if (provider !== "paddle" && provider !== "stripe") {
    throw new Error(`Invalid BILLING_PROVIDER: ${provider}`);
  }
  return provider;
}

export function isBillingConfigured(): boolean {
  try {
    assertBillingConfigured();
    return true;
  } catch {
    return false;
  }
}

export function assertBillingConfigured(): void {
  const provider = getActiveBillingProvider();
  required("BILLING_PRICE_PRO_MONTHLY");
  required("BILLING_PRICE_PRO_ANNUAL");
  required("APP_URL");

  if (provider === "paddle") {
    required("PADDLE_API_KEY");
    required("PADDLE_CLIENT_TOKEN");
    required("PADDLE_WEBHOOK_SECRET");
  }

  if (provider === "stripe") {
    required("STRIPE_SECRET_KEY");
    required("STRIPE_WEBHOOK_SECRET");
    required("STRIPE_PUBLISHABLE_KEY");
  }
}

export function getBillingConfig() {
  const provider = getActiveBillingProvider();

  return {
    provider,
    appUrl: process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000",
    prices: {
      pro: {
        monthly: process.env.BILLING_PRICE_PRO_MONTHLY ?? "",
        annual: process.env.BILLING_PRICE_PRO_ANNUAL ?? "",
      },
    },
    paddle: {
      apiKey: optional("PADDLE_API_KEY"),
      webhookSecret: optional("PADDLE_WEBHOOK_SECRET"),
      clientToken: optional("PADDLE_CLIENT_TOKEN"),
      environment:
        (process.env.PADDLE_ENV?.trim() as "sandbox" | "production") ??
        "sandbox",
    },
    stripe: {
      secretKey: optional("STRIPE_SECRET_KEY"),
      webhookSecret: optional("STRIPE_WEBHOOK_SECRET"),
      publishableKey: optional("STRIPE_PUBLISHABLE_KEY"),
    },
  };
}

export function getPriceId(interval: BillingInterval): string {
  const config = getBillingConfig();
  const priceId = config.prices.pro[interval];
  if (!priceId) {
    throw new Error(`No price configured for interval: ${interval}`);
  }
  return priceId;
}

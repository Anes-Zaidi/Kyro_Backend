import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Json } from "../../types/database.types";
import type { SubscriptionUpdate } from "../billing/types";

export async function applySubscriptionUpdate(update: SubscriptionUpdate) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .update({
      subscription_tier: update.tier,
      subscription_status: update.status,
      trial_ends_at: update.trialEndsAt,
      billing_provider: update.billingProvider,
      billing_customer_id: update.billingCustomerId,
      billing_subscription_id: update.billingSubscriptionId,
      billing_price_id: update.billingPriceId,
      billing_interval: update.billingInterval,
      updated_at: new Date().toISOString(),
    })
    .eq("id", update.userId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function findProfileByBillingCustomerId(
  provider: Enums<"billing_provider">,
  customerId: string,
) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("billing_provider", provider)
    .eq("billing_customer_id", customerId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function insertBillingEvent(input: {
  provider: Enums<"billing_provider">;
  externalEventId: string;
  eventType: string;
  userId: string | null;
  payload: unknown;
}) {
  const { error } = await supabaseAdmin.from("billing_events").insert({
    provider: input.provider,
    external_event_id: input.externalEventId,
    event_type: input.eventType,
    user_id: input.userId,
    payload: input.payload as Json,
  });

  if (error?.code === "23505") {
    return { duplicate: true };
  }
  if (error) throw error;
  return { duplicate: false };
}

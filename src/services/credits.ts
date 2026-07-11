import { localDateKey } from "../lib/dates";
import {
  CREDIT_COST_PER_LLM,
  isActivePro,
  launchFreePeriod,
  monthlyCreditAllowance,
} from "../config/credits";
import { getProfile, upsertProfile } from "./db/profile";
import { trackServerEvent } from "./analytics/posthog";

export class InsufficientCreditsError extends Error {
  status = 402;

  constructor(
    public remaining: number,
    public allowance: number,
    public isPro: boolean,
  ) {
    super(
      launchFreePeriod()
        ? `You've used all ${allowance} AI credits for this month. They reset at the start of next month.`
        : isPro
          ? `You've used all ${allowance} Pro AI credits for this month.`
          : `You've used all ${allowance} AI credits for this month. Upgrade to Pro for 500 credits per month.`,
    );
    this.name = "InsufficientCreditsError";
  }
}

function currentPeriodKey(timezone: string | null | undefined): string {
  return localDateKey(timezone).slice(0, 7);
}

function nextPeriodStartIso(timezone: string | null | undefined): string {
  const key = currentPeriodKey(timezone);
  const [year, month] = key.split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${nextYear}-${pad(nextMonth)}-01T00:00:00.000Z`;
}

async function loadProfileForCredits(userId: string) {
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Profile not found");
  return profile;
}

async function ensureCurrentPeriod(userId: string) {
  const profile = await loadProfileForCredits(userId);
  const period = currentPeriodKey(profile.timezone);

  if (profile.ai_credits_period === period) {
    return profile;
  }

  return upsertProfile(userId, {
    ai_credits_used: 0,
    ai_credits_period: period,
  });
}

export async function getCreditStatus(userId: string) {
  const profile = await ensureCurrentPeriod(userId);
  const launch = launchFreePeriod();
  const pro = isActivePro(
    profile.subscription_tier,
    profile.subscription_status,
  );
  const allowance = monthlyCreditAllowance(
    profile.subscription_tier,
    profile.subscription_status,
  );
  const used = profile.ai_credits_used ?? 0;
  const remaining = Math.max(0, allowance - used);

  return {
    tier: launch ? ("launch" as const) : pro ? ("pro" as const) : ("free" as const),
    allowance,
    used,
    remaining,
    period: profile.ai_credits_period ?? currentPeriodKey(profile.timezone),
    resetsAt: nextPeriodStartIso(profile.timezone),
    costPerCall: CREDIT_COST_PER_LLM,
  };
}

export async function consumeCredits(
  userId: string,
  action: string,
  cost = CREDIT_COST_PER_LLM,
) {
  const profile = await ensureCurrentPeriod(userId);
  const pro = isActivePro(
    profile.subscription_tier,
    profile.subscription_status,
  );
  const allowance = monthlyCreditAllowance(
    profile.subscription_tier,
    profile.subscription_status,
  );
  const used = profile.ai_credits_used ?? 0;
  const remaining = allowance - used;

  if (remaining < cost) {
    throw new InsufficientCreditsError(
      Math.max(0, remaining),
      allowance,
      pro,
    );
  }

  await upsertProfile(userId, {
    ai_credits_used: used + cost,
    ai_credits_period: profile.ai_credits_period ?? currentPeriodKey(profile.timezone),
  });

  trackServerEvent(userId, "server_credits_consumed", { action, cost });
  return getCreditStatus(userId);
}

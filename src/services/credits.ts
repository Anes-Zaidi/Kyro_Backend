import { localDateKey } from "../lib/dates";
import {
  CREDIT_COST_PER_LLM,
  freeMonthlyAllowance,
  isProUnlimited,
} from "../config/credits";
import { getProfile, upsertProfile } from "./db/profile";

export class InsufficientCreditsError extends Error {
  status = 402;

  constructor(
    public remaining: number,
    public allowance: number,
  ) {
    super(
      `You've used all ${allowance} AI credits for this month. Upgrade to Pro for unlimited AI.`,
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
  const unlimited = isProUnlimited(
    profile.subscription_tier,
    profile.subscription_status,
  );
  const allowance = unlimited ? null : freeMonthlyAllowance();
  const used = profile.ai_credits_used ?? 0;
  const remaining =
    allowance == null ? null : Math.max(0, allowance - used);

  return {
    unlimited,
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

  if (
    isProUnlimited(profile.subscription_tier, profile.subscription_status)
  ) {
    return getCreditStatus(userId);
  }

  const allowance = freeMonthlyAllowance();
  const used = profile.ai_credits_used ?? 0;
  const remaining = allowance - used;

  if (remaining < cost) {
    throw new InsufficientCreditsError(Math.max(0, remaining), allowance);
  }

  await upsertProfile(userId, {
    ai_credits_used: used + cost,
    ai_credits_period: profile.ai_credits_period ?? currentPeriodKey(profile.timezone),
  });

  void action;
  return getCreditStatus(userId);
}

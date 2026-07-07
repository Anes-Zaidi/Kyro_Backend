export const CREDIT_COST_PER_LLM = 1;

export function launchFreePeriod(): boolean {
  return process.env.LAUNCH_FREE_PERIOD === "true";
}

export function launchMonthlyAllowance(): number {
  const raw = process.env.AI_CREDITS_LAUNCH_ALLOWANCE;
  const parsed = raw ? Number.parseInt(raw, 10) : 100;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 100;
}

export function freeMonthlyAllowance(): number {
  const raw = process.env.AI_CREDITS_FREE_MONTHLY;
  const parsed = raw ? Number.parseInt(raw, 10) : 50;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
}

export function proMonthlyAllowance(): number {
  const raw = process.env.AI_CREDITS_PRO_MONTHLY;
  const parsed = raw ? Number.parseInt(raw, 10) : 500;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 500;
}

export function isActivePro(
  tier: string | null | undefined,
  status: string | null | undefined,
): boolean {
  if (tier !== "pro") return false;
  return status === "active" || status === "trialing";
}

export function monthlyCreditAllowance(
  tier: string | null | undefined,
  status: string | null | undefined,
): number {
  if (launchFreePeriod()) return launchMonthlyAllowance();
  if (isActivePro(tier, status)) return proMonthlyAllowance();
  return freeMonthlyAllowance();
}

export const CREDIT_COST_PER_LLM = 1;

export function freeMonthlyAllowance(): number {
  const raw = process.env.AI_CREDITS_FREE_MONTHLY;
  const parsed = raw ? Number.parseInt(raw, 10) : 50;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
}

export function isProUnlimited(
  tier: string | null | undefined,
  status: string | null | undefined,
): boolean {
  if (tier !== "pro") return false;
  return status === "active" || status === "trialing";
}

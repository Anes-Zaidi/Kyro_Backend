const READ_ONLY_PLAN = /\bwhat('s| is)\s+my\s+plan\b/i;

const IMMEDIATE_PLAN =
  /\b(plan|replan|schedule)\b.*\b(day|today|my day)\b/i;
const PLAN_MY_DAY = /\bplan\s+my\s+day\b/i;
const CAN_YOU_PLAN = /\bcan\s+(you|u)\s+plan\b/i;

/** True when the user is asking for an immediate replan (not read-only plan questions). */
export function detectImmediatePlanIntent(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  if (READ_ONLY_PLAN.test(text)) return false;
  return (
    IMMEDIATE_PLAN.test(text) ||
    PLAN_MY_DAY.test(text) ||
    CAN_YOU_PLAN.test(text)
  );
}

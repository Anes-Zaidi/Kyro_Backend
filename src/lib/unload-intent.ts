/**
 * Heuristic for the Home chat: does this message read like a brain dump
 * (many thoughts to sort) rather than a plan/companion question?
 *
 * Kept intentionally simple (v1). When unsure, prefer the narrower answer
 * (false → companion path), then the intent LLM may resolve ambiguous cases.
 * Tuned by `unload-intent.test.ts`.
 */

const UNLOAD_CUES =
  /\b(unload|brain\s*dump|dump this|get this out(?:\s+of\s+my\s+head)?)\b/i;

/** Short "plan my day" / "what's my plan" questions stay on the companion path. */
const PLAN_QUESTION = /\bplan\s+my\s+day\b|\bwhat('s| is)\s+my\s+plan\b/i;

const TASK_VERBS =
  /\b(call|email|finish|send|buy|book|write|fix|review|schedule|pay|pick\s+up|remind|prep|prepare|submit|clean|read|meet|text|message|order|renew|cancel|reply|draft|add|build|implement|create|set\s+up|ship)\b/i;

/** Single-item "park this for later" openings. */
const SINGLE_CAPTURE =
  /^(i\s+)?(should|need to|have to|gotta|remind me to)\b/i;

const ADD_CREATE_CAPTURE =
  /^(add|create|build)\b.+/i;

/** Advice / question forms that must stay on companion even if they contain "should". */
const ADVICE_QUESTION =
  /\?$|^(how|what|why|when|where|can you|could you|should i|do you think)\b/i;

const SIGNAL_WORDS = [
  "tomorrow",
  "deadline",
  "remind",
  "idea",
  "need to",
  "have to",
  "should",
];

const TRIVIAL_CHAT =
  /^(hi|hello|hey|thanks|thank you|thx|ok|okay|cool|got it|good morning|good afternoon|good evening|how are you|yo+)\W*$/i;

function isAdviceQuestion(text: string): boolean {
  const t = text.trim();
  if (ADVICE_QUESTION.test(t)) return true;
  // "how should I…" mid-sentence advice
  if (/\bhow\s+should\s+i\b/i.test(t)) return true;
  if (/\bwhat\s+should\s+i\b/i.test(t) && t.includes("?")) return true;
  return false;
}

export function looksLikeUnload(text: string): boolean {
  const t = text.trim();
  if (!t) return false;

  // Explicit intent always wins.
  if (UNLOAD_CUES.test(t)) return true;

  // Advice / plan questions are not captures.
  if (isAdviceQuestion(t)) return false;

  // Short plan questions are not unloads.
  if (PLAN_QUESTION.test(t) && t.length < 120) return false;

  // Single-item capture: "I should add a conversations table…"
  if (SINGLE_CAPTURE.test(t) && t.length >= 12 && t.length < 200) {
    return true;
  }
  if (ADD_CREATE_CAPTURE.test(t) && t.length < 200 && !isAdviceQuestion(t)) {
    return true;
  }

  // Long free-form text reads like a dump.
  if (t.length >= 120) return true;

  // Multiple lines of thoughts.
  const lines = t
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 3) return true;

  // Two or more task-like clauses separated by commas/semicolons.
  const clauses = t
    .split(/[,;]/)
    .map((c) => c.trim())
    .filter(Boolean);
  const taskClauses = clauses.filter((c) => TASK_VERBS.test(c));
  if (clauses.length >= 2 && taskClauses.length >= 2) return true;

  // Two or more capture signal words.
  const lower = t.toLowerCase();
  const signalCount = SIGNAL_WORDS.filter((w) => lower.includes(w)).length;
  if (signalCount >= 2) return true;

  return false;
}

/**
 * True when the message is not a clear unload, not a clear plan/advice question,
 * and not trivial chat — worth a cheap LLM intent check.
 */
export function isAmbiguousChatIntent(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (looksLikeUnload(t)) return false;
  if (PLAN_QUESTION.test(t) && t.length < 120) return false;
  if (isAdviceQuestion(t)) return false;
  if (TRIVIAL_CHAT.test(t)) return false;
  if (t.split(/\s+/).filter(Boolean).length <= 2) return false;

  const len = t.length;
  if (len >= 20 && len <= 200) return true;

  const lower = t.toLowerCase();
  const signalCount = SIGNAL_WORDS.filter((w) => lower.includes(w)).length;
  if (signalCount === 1 && len >= 15) return true;

  return false;
}

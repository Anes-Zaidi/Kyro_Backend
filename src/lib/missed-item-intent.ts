const MISSED_PATTERNS: RegExp[] = [
  /\b(?:i\s+)?missed\s+(?:my\s+)?(.+?)(?:\s+today|\s+this\s+(?:morning|afternoon|evening)|[.!?]|$)/i,
  /\b(?:i\s+)?didn['']t\s+(?:do|make|get\s+to)\s+(?:my\s+)?(.+?)(?:\s+today|[.!?]|$)/i,
  /\b(?:i\s+)?forgot\s+(?:to\s+do\s+)?(?:my\s+)?(.+?)(?:\s+today|[.!?]|$)/i,
  /\b(?:i\s+)?skipped\s+(?:my\s+)?(.+?)(?:\s+today|[.!?]|$)/i,
];

const REJECT_TIME_SLOT =
  /^(?:no|nope|nah|not\s+really|don['']t|do\s+not)(?:\s|[,.!?]|$)/i;

const TIME_IN_MESSAGE =
  /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|\b\d{1,2}:\d{2}\b/i;

const RESCHEDULE_CONTEXT =
  /(?:another\s+time|different\s+time|reschedule|fit\s+in|when\s+would|plan\s+.+\s+for)/i;

const TIME_PROPOSAL_LABEL =
  /(?:how\s+about|what\s+about|try|schedule|plan|move)\s+(.+?)\s+(?:at|for)\s+\d/i;

function cleanLabel(raw: string): string {
  return raw
    .replace(/\s+(today|this morning|this afternoon|this evening)$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
}

function titleCase(label: string): string {
  if (!label) return label;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Rule-based detection when the companion LLM omits missedItem metadata. */
export function detectMissedItemReport(
  message: string,
): { label: string } | null {
  const text = message.trim();
  if (!text) return null;

  for (const pattern of MISSED_PATTERNS) {
    const match = text.match(pattern);
    if (!match?.[1]) continue;
    const label = cleanLabel(match[1]);
    if (label.length >= 2) {
      return { label: titleCase(label) };
    }
  }

  return null;
}

/** User declined a proposed time slot in free text (not via follow-up chips). */
export function detectRejectedTimeSlot(
  userMessage: string,
  lastAssistantMessage: string | undefined,
): boolean {
  if (!lastAssistantMessage?.trim()) return false;
  const text = userMessage.trim();
  if (!REJECT_TIME_SLOT.test(text)) return false;

  const assistant = lastAssistantMessage;
  return (
    TIME_IN_MESSAGE.test(assistant) ||
    RESCHEDULE_CONTEXT.test(assistant)
  );
}

/** Extract schedule item label from a companion time proposal. */
export function extractLabelFromTimeProposal(
  assistantMessage: string,
): string | null {
  const match = assistantMessage.match(TIME_PROPOSAL_LABEL);
  if (!match?.[1]) return null;
  const label = cleanLabel(match[1]);
  return label.length >= 2 ? titleCase(label) : null;
}

export type BulkMissedReport = {
  deferToTomorrow: boolean;
};

const BULK_MISSED_PATTERNS: RegExp[] = [
  /\bskipped\s+(?:what\s+was\s+)?(?:programmed|planned|everything|most|all)\b/i,
  /\bmissed\s+(?:most\s+of\s+)?(?:the\s+)?(?:morning|my\s+morning|today)\b/i,
  /\b(?:had|have)\s+.+\s+come\s+(?:to|over)\b/i,
  /\bskipped\s+(?:everything|all|most)\s+(?:before|prior\s+to)\b/i,
  /\bbefore\s+(?:noon|12(?:\s*pm)?)\b.*\b(skip|miss|couldn't|didn't)\b/i,
  /\bthis\s+morning\b.*\b(skip|miss|couldn't|didn't)\b/i,
  /\b(?:skip|miss|couldn't|didn't).*\b(?:this\s+morning|before\s+noon)\b/i,
];

const DEFER_TOMORROW =
  /\b(handle|do|move|pick\s*up|try)\s+(?:it\s+)?tomorrow\b|\btomorrow\b.*\b(skip|miss|couldn't|didn't|install|technician|programmed|planned)\b/i;

/** Rule-based bulk skip when the companion LLM omits missedItems metadata. */
export function detectBulkMissedReport(message: string): BulkMissedReport | null {
  const text = message.trim();
  if (!text) return null;

  const deferToTomorrow = DEFER_TOMORROW.test(text);
  const matchesBulk = BULK_MISSED_PATTERNS.some((pattern) => pattern.test(text));

  if (matchesBulk) {
    return { deferToTomorrow };
  }

  if (
    deferToTomorrow &&
    /\b(skip|miss|couldn't|didn't|install|technician|guy|programmed|planned|most|all)\b/i.test(
      text,
    )
  ) {
    return { deferToTomorrow: true };
  }

  return null;
}

import { z } from "zod";
import type { FollowUpPrompt } from "./follow-up";

/**
 * Whitelisted UI blocks the Today assistant may emit into the chat thread.
 * The model proposes these; the frontend maps `type` → a React component.
 * Never free-form HTML/Markdown widgets.
 */

export const FollowUpOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  action: z.string(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const FollowUpPromptSchema = z.object({
  id: z.string(),
  question: z.string().optional(),
  options: z.array(FollowUpOptionSchema),
  allowFreeText: z.boolean(),
  expiresAfterTurns: z.number().optional(),
});

export const ChatPartSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), content: z.string() }),
  z.object({ type: z.literal("follow_up"), prompt: FollowUpPromptSchema }),
  z.object({
    type: z.literal("brain_dump_items"),
    brainDumpId: z.string(),
    /** Pending items needing confirm; client may poll for updates. */
    itemIds: z.array(z.string()),
  }),
  z.object({
    type: z.literal("schedule_summary"),
    blockCount: z.number(),
    summary: z.string().optional(),
  }),
  z.object({
    type: z.literal("status"),
    kind: z.enum(["sorting", "planning", "done", "error"]),
    message: z.string(),
  }),
]);

export type ChatPart = z.infer<typeof ChatPartSchema>;

export const ChatPartsSchema = z.array(ChatPartSchema);

/**
 * Build the preferred `parts` array from the legacy response shape so every
 * `/api/today/chat` response can carry `parts` without changing behavior.
 *
 * By default this mirrors the current UI exactly: a text bubble followed by
 * follow-up chips. `schedule_summary` is only emitted when a caller explicitly
 * opts in (`includeScheduleSummary`), keeping legacy flows visually identical.
 */
export function partsFromLegacy(input: {
  reply: string;
  followUp?: FollowUpPrompt | null;
  scheduleCount?: number;
  summary?: string;
  includeScheduleSummary?: boolean;
}): ChatPart[] {
  const parts: ChatPart[] = [];

  if (input.reply && input.reply.trim().length > 0) {
    parts.push({ type: "text", content: input.reply });
  }

  if (
    input.includeScheduleSummary &&
    typeof input.scheduleCount === "number" &&
    input.scheduleCount > 0
  ) {
    parts.push({
      type: "schedule_summary",
      blockCount: input.scheduleCount,
      ...(input.summary ? { summary: input.summary } : {}),
    });
  }

  if (input.followUp) {
    parts.push({ type: "follow_up", prompt: input.followUp });
  }

  return parts;
}

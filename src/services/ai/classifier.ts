import { z } from "zod";
import {
  buildTodayTimeContext,
  normalizeClassifierDatetime,
} from "../../lib/dates";
import { callLlmJson } from "./llm";
import { CLASSIFIER_PROMPT } from "../../prompts/classifier";
import { getProfile } from "../db/profile";
import {
  deleteItemsForDump,
  insertBrainDumpItems,
} from "../db/brain_dump_items";
import {
  finalizeBrainDumpClassification,
  getBrainDump,
  resetClassification,
  setClassificationStatus,
} from "../db/brain_dumps";
import { getGoals } from "../db/goals";
import {
  applyBrainDumpItemAuto,
  resolveSuggestedGoalIds,
  type ParsedClassifierItem,
} from "./brain-dump-router";

const ClassifierItemSchema = z.object({
  content: z.string().min(1),
  classification: z.enum([
    "goal",
    "task",
    "reminder",
    "journal_entry",
    "memory",
    "idea",
    "none",
  ]),
  reasoning: z.string(),
  suggested_title: z.string().optional().default(""),
  suggest_reminder_at: z.string().optional().default(""),
  suggested_goal_title: z.string().optional().default(""),
});

const ClassificationSchema = z.object({
  items: z.array(ClassifierItemSchema).min(1),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

export function buildClassifierUserMessage(
  rawContent: string,
  goals: { title: string }[],
  timezone: string | null | undefined,
) {
  const timeContext = buildTodayTimeContext(timezone, []);
  const goalLines =
    goals.length > 0
      ? goals.map((g) => `- ${g.title}`).join("\n")
      : "(none yet)";

  return `Current local time: ${timeContext.localTimeLabel} (${timeContext.currentLocalTime})
Today's date: ${timeContext.localDate}
Timezone: ${timeContext.timezone}

Active goals:
${goalLines}

Brain dump:
${rawContent}`;
}

export async function classifyText(
  userId: string,
  rawContent: string,
  goals: { title: string }[] = [],
  timezone?: string | null,
): Promise<ClassificationResult> {
  const tz =
    timezone !== undefined
      ? timezone
      : ((await getProfile(userId))?.timezone ?? null);

  return callLlmJson(
    [
      { role: "system", content: CLASSIFIER_PROMPT },
      {
        role: "user",
        content: buildClassifierUserMessage(rawContent, goals, tz),
      },
    ],
    ClassificationSchema,
    { userId, action: "brain_dump_classify" },
  );
}

/**
 * Runs classification for a saved brain dump, splits into items, auto-applies
 * low-risk types, and marks the parent complete or failed.
 */
export async function classifyAndPersist(userId: string, brainDumpId: string) {
  const dump = await getBrainDump(userId, brainDumpId);
  if (!dump) return;

  try {
    await deleteItemsForDump(userId, brainDumpId);

    const profile = await getProfile(userId);
    const tz = profile?.timezone ?? null;
    const goals = await getGoals(userId);
    const result = await classifyText(
      userId,
      dump.raw_content,
      goals.map((g) => ({ title: g.title })),
      tz,
    );

    const resolvedItems = await resolveSuggestedGoalIds(
      userId,
      result.items as ParsedClassifierItem[],
    );

    const inserted = await insertBrainDumpItems(
      userId,
      brainDumpId,
      resolvedItems.map((item, index) => ({
        content: item.content.trim(),
        classification: item.classification,
        reasoning: item.reasoning,
        suggested_title: item.suggested_title?.trim() || null,
        suggest_reminder_at: normalizeClassifierDatetime(
          item.suggest_reminder_at,
          tz,
        ),
        suggested_goal_id: item.suggested_goal_id,
        action_status: "pending",
        sort_order: index,
      })),
    );

    const applied: typeof inserted = [];
    for (const item of inserted) {
      const updated = await applyBrainDumpItemAuto(userId, item, brainDumpId);
      applied.push(updated);
    }

    await finalizeBrainDumpClassification(userId, brainDumpId);

    return { items: applied };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Classification failed";
    await setClassificationStatus(userId, brainDumpId, "failed", message);
    throw err;
  }
}

export async function retryClassification(userId: string, brainDumpId: string) {
  await resetClassification(userId, brainDumpId);
  await deleteItemsForDump(userId, brainDumpId);
  return classifyAndPersist(userId, brainDumpId);
}

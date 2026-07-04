import { z } from "zod";
import { callLlmJson } from "./llm";
import { CLASSIFIER_PROMPT } from "../../prompts/classifier";
import {
  classifyBrainDump,
  getBrainDump,
} from "../db/brain_dumps";
import { createReminder } from "../db/reminders";

const ClassificationSchema = z.object({
  classification: z.enum([
    "goal",
    "task",
    "reminder",
    "journal_entry",
    "memory",
    "none",
  ]),
  reasoning: z.string(),
  suggested_title: z.string().optional().default(""),
  suggest_reminder_at: z.string().optional().default(""),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

export async function classifyText(
  rawContent: string,
): Promise<ClassificationResult> {
  return callLlmJson(
    [
      { role: "system", content: CLASSIFIER_PROMPT },
      { role: "user", content: rawContent },
    ],
    ClassificationSchema,
  );
}

/**
 * Runs classification for a saved brain dump and persists the result. If the
 * dump is a reminder, spawns a linked reminder. Designed to run detached from
 * the request lifecycle (fire-and-forget).
 */
export async function classifyAndPersist(userId: string, brainDumpId: string) {
  const dump = await getBrainDump(userId, brainDumpId);
  if (!dump) return;

  const result = await classifyText(dump.raw_content);

  let linkedEntityId: string | null = null;
  let linkedEntityType:
    | "goal"
    | "milestone"
    | "task"
    | "schedule_item"
    | "reminder"
    | "journal_entry"
    | null = null;

  if (result.classification === "reminder") {
    const remindAt =
      result.suggest_reminder_at && result.suggest_reminder_at.length > 0
        ? result.suggest_reminder_at
        : null;

    const reminder = await createReminder(userId, {
      content: result.suggested_title || dump.raw_content,
      remind_at: remindAt,
      created_from: "reminder",
      source_brain_dump_id: dump.id,
      status: "pending",
    });

    linkedEntityId = reminder.id;
    linkedEntityType = "reminder";
  }

  await classifyBrainDump(
    userId,
    dump.id,
    result.classification,
    result.reasoning,
    linkedEntityId,
    linkedEntityType,
  );

  return result;
}

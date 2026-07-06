import { z } from "zod";
import { InsufficientCreditsError } from "../credits";
import { callLlmJson } from "./llm";
import { REFLECTION_PROMPT } from "../../prompts/reflection";
import { getTodaySchedule } from "../db/schedule";

const ReflectionSchema = z.object({ prompt: z.string() });

const FALLBACK_PROMPT =
  "How did today actually feel? Write whatever's on your mind.";

/**
 * Generates a single reflective journal prompt based on what the user completed
 * today. Lightweight — falls back to a gentle default if the LLM is unavailable.
 *
 * PRIVACY BOUNDARY: this function only reads *completed schedule item titles*.
 * Journal `content` and `mood` are NEVER read here or included in any
 * OpenRouter payload — the "never used to train AI" trust marker in the Journal
 * UI depends on this remaining true. Do not add journal content to the prompt.
 */
export async function generateReflectionPrompt(
  userId: string,
  dateStr?: string,
  timezone?: string | null,
): Promise<string> {
  const schedule = await getTodaySchedule(userId, dateStr, timezone);
  const completed = schedule
    .filter((item) => item.status === "completed")
    .map((item) => item.title);

  try {
    const result = await callLlmJson(
      [
        { role: "system", content: REFLECTION_PROMPT },
        {
          role: "user",
          content: JSON.stringify({ completed_today: completed }),
        },
      ],
      ReflectionSchema,
      { userId, action: "journal_reflection" },
    );
    return result.prompt || FALLBACK_PROMPT;
  } catch (err) {
    if (err instanceof InsufficientCreditsError) throw err;
    return FALLBACK_PROMPT;
  }
}

import type { OpenRouterChatResponse } from "../../types/chat";
import { parseChatResponse } from "../../lib/outputParser";
import { isTransientFetchError } from "../../lib/llm-errors";
import { consumeCredits } from "../credits";
import type { z } from "zod";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_FETCH_ATTEMPTS = 3;

type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

export type LlmCreditContext = {
  userId: string;
  action: string;
  cost?: number;
  /** Shown on schema/JSON retry — be specific about required keys */
  schemaRetryHint?: string;
};

export { isLlmParseError, isTransientFetchError } from "../../lib/llm-errors";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function defaultSchemaRetryHint(): string {
  return "Your previous response was not valid JSON. Return ONLY a valid JSON object matching the schema described in the system prompt. No markdown, no prose, no analysis or reasoning fields.";
}

async function fetchOpenRouterJson(
  messages: LlmMessage[],
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  let lastErr: unknown;
  for (let attempt = 1; attempt <= OPENROUTER_FETCH_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
          "X-Title": "Kyro",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.2,
          response_format: { type: "json_object" },
        }),
      });

      const data = (await response.json()) as OpenRouterChatResponse;

      if (!response.ok) {
        throw new Error(data.error?.message ?? "OpenRouter request failed");
      }

      return data.choices?.[0]?.message?.content ?? "";
    } catch (err) {
      lastErr = err;
      const transient = isTransientFetchError(err);
      if (!transient || attempt === OPENROUTER_FETCH_ATTEMPTS) {
        throw err;
      }
      console.warn(
        `[llm] OpenRouter fetch failed (attempt ${attempt}/${OPENROUTER_FETCH_ATTEMPTS}), retrying…`,
        err,
      );
      await sleep(400 * attempt);
    }
  }

  throw lastErr;
}

/**
 * Generic OpenRouter call that expects a JSON object back and validates it
 * against the provided Zod schema. Shared by the planner, classifier, and
 * reflection services.
 */
export async function callLlmJson<T>(
  messages: LlmMessage[],
  schema: z.ZodSchema<T>,
  credit?: LlmCreditContext,
): Promise<T> {
  const raw = await fetchOpenRouterJson(messages);

  try {
    const parsed = parseChatResponse(raw, schema, {
      schemaLabel: credit?.action,
    });
    if (credit) {
      await consumeCredits(credit.userId, credit.action, credit.cost);
    }
    return parsed;
  } catch (firstErr) {
    console.warn("[llm] JSON parse failed, retrying once", {
      action: credit?.action ?? null,
      error: firstErr instanceof Error ? firstErr.message : String(firstErr),
    });
    const retryHint = credit?.schemaRetryHint ?? defaultSchemaRetryHint();
    const retryRaw = await fetchOpenRouterJson([
      ...messages,
      { role: "assistant", content: raw },
      { role: "user", content: retryHint },
    ]);
    try {
      const parsed = parseChatResponse(retryRaw, schema, {
        schemaLabel: credit?.action,
      });
      if (credit) {
        await consumeCredits(credit.userId, credit.action, credit.cost);
      }
      return parsed;
    } catch (retryErr) {
      console.error("[llm] JSON parse failed after retry", {
        action: credit?.action ?? null,
        firstError: firstErr instanceof Error ? firstErr.message : String(firstErr),
        retryError: retryErr instanceof Error ? retryErr.message : String(retryErr),
      });
      throw firstErr;
    }
  }
}

export async function callLlmText(
  messages: LlmMessage[],
  credit?: LlmCreditContext,
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured");

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
      "X-Title": "Kyro",
    },
    body: JSON.stringify({ model, messages }),
  });

  const data = (await response.json()) as OpenRouterChatResponse;
  if (!response.ok) {
    throw new Error(data.error?.message ?? "OpenRouter request failed");
  }
  const text = (data.choices?.[0]?.message?.content ?? "").trim();
  if (credit) {
    await consumeCredits(credit.userId, credit.action, credit.cost);
  }
  return text;
}

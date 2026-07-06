import type { OpenRouterChatResponse } from "../../types/chat";
import { parseChatResponse } from "../../lib/outputParser";
import {
  errorCauseCode,
  isTransientFetchError,
} from "../../lib/llm-errors";
import { consumeCredits } from "../credits";
import type { z } from "zod";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_FETCH_ATTEMPTS = 3;

type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

export type LlmCreditContext = {
  userId: string;
  action: string;
  cost?: number;
};

export { isLlmParseError, isTransientFetchError } from "../../lib/llm-errors";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
          response_format: { type: "json_object" },
        }),
      });

      const data = (await response.json()) as OpenRouterChatResponse;

      if (!response.ok) {
        throw new Error(data.error?.message ?? "OpenRouter request failed");
      }

      // #region agent log
      fetch("http://127.0.0.1:7369/ingest/12e774e5-3e8a-47a1-9802-cf9a8287579f", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Debug-Session-Id": "b55f9f",
        },
        body: JSON.stringify({
          sessionId: "b55f9f",
          runId: "llm-fetch",
          hypothesisId: "NET-RETRY",
          location: "llm.ts:fetchOpenRouterJson",
          message: "OpenRouter fetch succeeded",
          data: { attempt, messageCount: messages.length },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion

      return data.choices?.[0]?.message?.content ?? "";
    } catch (err) {
      lastErr = err;
      const transient = isTransientFetchError(err);
      // #region agent log
      fetch("http://127.0.0.1:7369/ingest/12e774e5-3e8a-47a1-9802-cf9a8287579f", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Debug-Session-Id": "b55f9f",
        },
        body: JSON.stringify({
          sessionId: "b55f9f",
          runId: "llm-fetch",
          hypothesisId: "NET-RETRY",
          location: "llm.ts:fetchOpenRouterJson",
          message: transient ? "OpenRouter transient fetch failure" : "OpenRouter fetch failed",
          data: {
            attempt,
            transient,
            error: err instanceof Error ? err.message : String(err),
            causeCode: errorCauseCode(err),
          },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion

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
    const retryRaw = await fetchOpenRouterJson([
      ...messages,
      { role: "assistant", content: raw },
      {
        role: "user",
        content:
          "Your previous response was not valid JSON. Return ONLY a valid JSON object matching the schema described in the system prompt. No markdown, no prose.",
      },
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

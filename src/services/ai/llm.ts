import type { OpenRouterChatResponse } from "../../types/chat";
import { parseChatResponse } from "../../lib/outputParser";
import type { z } from "zod";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

async function fetchOpenRouterJson(
  messages: LlmMessage[],
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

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

  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * Generic OpenRouter call that expects a JSON object back and validates it
 * against the provided Zod schema. Shared by the planner, classifier, and
 * reflection services.
 */
export async function callLlmJson<T>(
  messages: LlmMessage[],
  schema: z.ZodSchema<T>,
): Promise<T> {
  const raw = await fetchOpenRouterJson(messages);

  try {
    return parseChatResponse(raw, schema);
  } catch (firstErr) {
    console.warn("[llm] JSON parse failed, retrying once");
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
      return parseChatResponse(retryRaw, schema);
    } catch {
      throw firstErr;
    }
  }
}

export async function callLlmText(
  messages: LlmMessage[],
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
  return (data.choices?.[0]?.message?.content ?? "").trim();
}

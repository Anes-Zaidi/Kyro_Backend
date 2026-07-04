import { z } from "zod";

function stripMarkdownFences(raw: string): string {
  let text = raw.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return text.trim();
}

/** Finds the first brace-balanced JSON object in a string. */
export function extractJsonObject(raw: string): string | null {
  const text = stripMarkdownFences(raw);
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  return null;
}

function logParseFailure(raw: string) {
  const preview = raw.length > 500 ? `${raw.slice(0, 500)}…` : raw;
  console.error(
    `[outputParser] failed to parse model output (len=${raw.length}): ${preview}`,
  );
}

export function parseChatResponse<T>(
  raw: string,
  schema: z.ZodSchema<T>,
): T {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Empty model output.");
  }

  try {
    return schema.parse(JSON.parse(trimmed));
  } catch {
    logParseFailure(raw);
  }

  const extracted = extractJsonObject(raw);
  if (!extracted) {
    throw new Error("No JSON found.");
  }

  try {
    return schema.parse(JSON.parse(extracted));
  } catch (err) {
    logParseFailure(raw);
    throw err;
  }
}

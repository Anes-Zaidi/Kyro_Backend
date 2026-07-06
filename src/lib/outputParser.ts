import { z } from "zod";

export type ParseChatOptions = {
  /** e.g. goal_decompose_intake — included in failure logs */
  schemaLabel?: string;
};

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

/** Walk parsed JSON and return the first nested value that satisfies the schema. */
export function deepFindSchemaMatch<T>(
  value: unknown,
  schema: z.ZodSchema<T>,
): T | null {
  const direct = schema.safeParse(value);
  if (direct.success) return direct.data;

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  for (const nested of Object.values(value as Record<string, unknown>)) {
    const found = deepFindSchemaMatch(nested, schema);
    if (found) return found;
  }

  return null;
}

function formatSchemaForLog(schema: z.ZodSchema<unknown>): string {
  try {
    return JSON.stringify(z.toJSONSchema(schema), null, 2);
  } catch {
    return schema.description?.trim() || "(could not serialize schema)";
  }
}

function formatZodIssues(err: unknown): { path: string; message: string }[] | undefined {
  if (!(err instanceof z.ZodError)) return undefined;
  return err.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(root)",
    message: issue.message,
  }));
}

function logParseFailure(
  raw: string,
  schema: z.ZodSchema<unknown>,
  details: {
    stage: "empty" | "json_syntax" | "no_object" | "schema";
    schemaLabel?: string;
    zodError?: unknown;
    parsedValue?: unknown;
    extractedJson?: string | null;
  },
) {
  const maxLen = 8000;
  const modelOutput =
    raw.length > maxLen
      ? `${raw.slice(0, maxLen)}\n… [truncated, total len=${raw.length}]`
      : raw;

  console.error("[outputParser] failed to parse model output", {
    stage: details.stage,
    schemaLabel: details.schemaLabel ?? null,
    outputLen: raw.length,
    modelOutput,
    extractedJson: details.extractedJson ?? null,
    parsedPreview:
      details.parsedValue !== undefined
        ? JSON.stringify(details.parsedValue).slice(0, 2000)
        : null,
    zodIssues: formatZodIssues(details.zodError),
    requiredSchema: formatSchemaForLog(schema),
  });
}

type ParseAttempt<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      stage: "json_syntax" | "no_object" | "schema";
      zodError?: unknown;
      parsedValue?: unknown;
      extractedJson?: string | null;
    };

function tryParseWithSchema<T>(
  raw: string,
  schema: z.ZodSchema<T>,
): ParseAttempt<T> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, stage: "no_object", extractedJson: null };
  }

  try {
    const direct = JSON.parse(trimmed);
    try {
      return { ok: true, data: schema.parse(direct) };
    } catch (err) {
      const nested = deepFindSchemaMatch(direct, schema);
      if (nested) return { ok: true, data: nested };
      return {
        ok: false,
        stage: "schema",
        zodError: err,
        parsedValue: direct,
        extractedJson: trimmed,
      };
    }
  } catch {
    /* fall through — may be prose-wrapped JSON */
  }

  const extracted = extractJsonObject(raw);
  if (!extracted) {
    return { ok: false, stage: "no_object", extractedJson: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extracted);
  } catch {
    return { ok: false, stage: "json_syntax", extractedJson: extracted };
  }

  try {
    return { ok: true, data: schema.parse(parsed) };
  } catch (err) {
    const nested = deepFindSchemaMatch(parsed, schema);
    if (nested) return { ok: true, data: nested };
    return {
      ok: false,
      stage: "schema",
      zodError: err,
      parsedValue: parsed,
      extractedJson: extracted,
    };
  }
}

export function parseChatResponse<T>(
  raw: string,
  schema: z.ZodSchema<T>,
  options?: ParseChatOptions,
): T {
  const trimmed = raw.trim();
  if (!trimmed) {
    logParseFailure(raw, schema, { stage: "empty", schemaLabel: options?.schemaLabel });
    throw new Error("Empty model output.");
  }

  const result = tryParseWithSchema(raw, schema);
  if (result.ok) return result.data;

  logParseFailure(raw, schema, {
    stage: result.stage,
    schemaLabel: options?.schemaLabel,
    zodError: result.zodError,
    parsedValue: result.parsedValue,
    extractedJson: result.extractedJson,
  });
  throw new Error("No valid JSON matching schema.");
}

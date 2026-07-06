import { describe, expect, it, vi, afterEach } from "vitest";
import { z } from "zod";
import { extractJsonObject, parseChatResponse } from "./outputParser";

const TestSchema = z.object({
  summary: z.string(),
  items: z.array(z.object({ title: z.string() })),
});

describe("extractJsonObject", () => {
  it("extracts JSON wrapped in prose", () => {
    const raw = 'Here is the plan:\n{"summary":"ok","items":[]}';
    expect(extractJsonObject(raw)).toBe('{"summary":"ok","items":[]}');
  });

  it("extracts JSON from markdown fences", () => {
    const raw = '```json\n{"summary":"ok","items":[]}\n```';
    expect(extractJsonObject(raw)).toBe('{"summary":"ok","items":[]}');
  });

  it("throws on malformed garbage that looks brace-balanced", () => {
    expect(() =>
      parseChatResponse('{"final{"                : null}', TestSchema),
    ).toThrow();
  });

  it("unwraps items nested under a spurious top-level key", () => {
    const raw =
      '{"final{" : { "items": [{ "content": "study italian", "classification": "task", "reasoning": "actionable", "suggested_title": "Study Italian", "suggest_reminder_at": "", "suggested_goal_title": "" }] }}';
    const ItemSchema = z.object({
      content: z.string(),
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
    const ClassifierSchema = z.object({
      items: z.array(ItemSchema).min(1),
    });
    const result = parseChatResponse(raw, ClassifierSchema);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].content).toBe("study italian");
  });
});

describe("parseChatResponse", () => {
  it("parses valid JSON directly", () => {
    const result = parseChatResponse(
      '{"summary":"Day plan","items":[{"title":"Work"}]}',
      TestSchema,
    );
    expect(result.summary).toBe("Day plan");
    expect(result.items).toHaveLength(1);
  });

  it("parses prose-wrapped JSON", () => {
    const result = parseChatResponse(
      'Sure! {"summary":"Adjusted","items":[]}',
      TestSchema,
    );
    expect(result.summary).toBe("Adjusted");
  });

  it("throws on empty object missing required fields", () => {
    expect(() => parseChatResponse("{}", TestSchema)).toThrow();
  });

  it("throws on empty string", () => {
    expect(() => parseChatResponse("", TestSchema)).toThrow(/Empty model output/);
  });

  it("logs model output and required schema on failure", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      parseChatResponse('[{ "role": "analysis" }]', TestSchema, {
        schemaLabel: "test_action",
      }),
    ).toThrow(/No valid JSON matching schema/);

    expect(errorSpy).toHaveBeenCalled();
    const payload = errorSpy.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.schemaLabel).toBe("test_action");
    expect(payload.modelOutput).toContain("analysis");
    expect(typeof payload.requiredSchema).toBe("string");
    expect(String(payload.requiredSchema)).toContain("summary");

    errorSpy.mockRestore();
  });
});

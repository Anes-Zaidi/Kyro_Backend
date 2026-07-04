import { describe, expect, it } from "vitest";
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
});

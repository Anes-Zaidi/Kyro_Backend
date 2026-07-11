import { describe, expect, it } from "vitest";
import { ChatPartsSchema, partsFromLegacy } from "./chat-parts";
import type { FollowUpPrompt } from "./follow-up";

const followUp: FollowUpPrompt = {
  id: "empty_plan_adjust",
  options: [
    { id: "retry", label: "Try again", action: "retry_plan" },
    { id: "keep", label: "Keep as is", action: "dismiss_plan" },
  ],
  allowFreeText: true,
  expiresAfterTurns: 1,
};

describe("partsFromLegacy", () => {
  it("emits a single text part for a plain reply", () => {
    const parts = partsFromLegacy({ reply: "Hello there" });
    expect(parts).toEqual([{ type: "text", content: "Hello there" }]);
  });

  it("skips text when reply is empty/whitespace", () => {
    expect(partsFromLegacy({ reply: "" })).toEqual([]);
    expect(partsFromLegacy({ reply: "   " })).toEqual([]);
  });

  it("appends a follow_up part after text", () => {
    const parts = partsFromLegacy({ reply: "Pick one", followUp });
    expect(parts).toHaveLength(2);
    expect(parts[0]).toEqual({ type: "text", content: "Pick one" });
    expect(parts[1]).toEqual({ type: "follow_up", prompt: followUp });
  });

  it("does not emit schedule_summary unless opted in", () => {
    const parts = partsFromLegacy({ reply: "Done", scheduleCount: 3 });
    expect(parts.some((p) => p.type === "schedule_summary")).toBe(false);
  });

  it("emits schedule_summary when opted in with a positive count", () => {
    const parts = partsFromLegacy({
      reply: "Done",
      scheduleCount: 3,
      summary: "Focus block first",
      includeScheduleSummary: true,
    });
    expect(parts).toContainEqual({
      type: "schedule_summary",
      blockCount: 3,
      summary: "Focus block first",
    });
  });

  it("produces parts that validate against the schema", () => {
    const parts = partsFromLegacy({
      reply: "Pick one",
      followUp,
      scheduleCount: 2,
      includeScheduleSummary: true,
    });
    expect(() => ChatPartsSchema.parse(parts)).not.toThrow();
  });
});

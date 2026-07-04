import { describe, expect, it } from "vitest";
import { detectImmediatePlanIntent } from "./plan-intent";

describe("detectImmediatePlanIntent", () => {
  it("detects plan my day phrasing", () => {
    expect(detectImmediatePlanIntent("can u plan my day?")).toBe(true);
    expect(detectImmediatePlanIntent("plan my day")).toBe(true);
    expect(detectImmediatePlanIntent("please replan today")).toBe(true);
    expect(detectImmediatePlanIntent("schedule my day for me")).toBe(true);
  });

  it("rejects read-only plan questions", () => {
    expect(detectImmediatePlanIntent("what's my plan")).toBe(false);
    expect(detectImmediatePlanIntent("what is my plan for today")).toBe(false);
  });

  it("rejects unrelated messages", () => {
    expect(detectImmediatePlanIntent("good morning")).toBe(false);
    expect(detectImmediatePlanIntent("")).toBe(false);
  });
});

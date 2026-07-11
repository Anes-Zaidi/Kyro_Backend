import { describe, expect, it } from "vitest";
import { isAmbiguousChatIntent, looksLikeUnload } from "./unload-intent";

describe("looksLikeUnload", () => {
  it("detects explicit unload cues", () => {
    expect(looksLikeUnload("unload: I have a lot on my mind")).toBe(true);
    expect(looksLikeUnload("brain dump time")).toBe(true);
    expect(looksLikeUnload("let me get this out of my head")).toBe(true);
  });

  it("detects multi-item task lists", () => {
    expect(
      looksLikeUnload("Call mom tomorrow, finish the deck, plan something light"),
    ).toBe(true);
    expect(looksLikeUnload("email boss, buy groceries, book flight")).toBe(true);
  });

  it("detects multi-line dumps", () => {
    expect(looksLikeUnload("gym\nlaundry\ncall the bank")).toBe(true);
  });

  it("detects long free-form text", () => {
    const long =
      "I keep thinking about the launch and how much is left to do before the demo and I still have not written the email to the investors";
    expect(long.length).toBeGreaterThanOrEqual(120);
    expect(looksLikeUnload(long)).toBe(true);
  });

  it("detects two or more signal words", () => {
    expect(looksLikeUnload("need to send this tomorrow")).toBe(true);
  });

  it("detects single-item I should / need to captures", () => {
    expect(
      looksLikeUnload(
        "I should add a conversations table to kyro to store each days conversation.",
      ),
    ).toBe(true);
    expect(looksLikeUnload("need to renew my passport this month")).toBe(true);
  });

  it("keeps advice questions on the companion path", () => {
    expect(looksLikeUnload("How should I split my workouts?")).toBe(false);
    expect(looksLikeUnload("what should I do about my energy?")).toBe(false);
  });

  it("keeps short plan questions on the companion path", () => {
    expect(looksLikeUnload("plan my day")).toBe(false);
    expect(looksLikeUnload("what's my plan?")).toBe(false);
    expect(looksLikeUnload("can you plan my day for me?")).toBe(false);
  });

  it("keeps short chatty messages on the companion path", () => {
    expect(looksLikeUnload("good morning")).toBe(false);
    expect(looksLikeUnload("thanks!")).toBe(false);
    expect(looksLikeUnload("how are you")).toBe(false);
    expect(looksLikeUnload("")).toBe(false);
  });
});

describe("isAmbiguousChatIntent", () => {
  it("is false for clear unload / advice / trivial chat", () => {
    expect(
      isAmbiguousChatIntent(
        "I should add a conversations table to kyro to store each days conversation.",
      ),
    ).toBe(false);
    expect(isAmbiguousChatIntent("How should I split my workouts?")).toBe(false);
    expect(isAmbiguousChatIntent("good morning")).toBe(false);
    expect(isAmbiguousChatIntent("thanks")).toBe(false);
    expect(isAmbiguousChatIntent("plan my day")).toBe(false);
  });

  it("flags mid-length unclear messages", () => {
    expect(
      isAmbiguousChatIntent(
        "thinking about maybe restructuring the goals page somehow",
      ),
    ).toBe(true);
  });
});

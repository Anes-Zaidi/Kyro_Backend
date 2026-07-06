import { describe, expect, it } from "vitest";
import {
  isLlmParseError,
  isTransientFetchError,
} from "./llm-errors";

describe("llm error helpers", () => {
  it("detects transient fetch errors", () => {
    const err = new TypeError("terminated") as TypeError & {
      cause: { code: string };
    };
    err.cause = { code: "ECONNRESET" };
    expect(isTransientFetchError(err)).toBe(true);
  });

  it("detects parse errors", () => {
    expect(
      isLlmParseError(new Error("No valid JSON matching schema.")),
    ).toBe(true);
    expect(isLlmParseError(new TypeError("terminated"))).toBe(false);
  });
});

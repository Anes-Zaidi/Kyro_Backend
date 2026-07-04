import { describe, expect, it } from "vitest";
import { errorMessage, isPostgresError } from "./errors";

describe("errorMessage", () => {
  it("reads Error.message", () => {
    expect(errorMessage(new Error("DB timeout"))).toBe("DB timeout");
  });

  it("reads Postgrest-like objects", () => {
    const pgErr = { code: "23503", message: "Foreign key violation" };
    expect(isPostgresError(pgErr)).toBe(true);
    expect(errorMessage(pgErr)).toBe("Foreign key violation");
  });

  it("falls back when unknown", () => {
    expect(errorMessage({ foo: 1 })).toBe("Planning failed.");
    expect(errorMessage(null, "Custom fallback")).toBe("Custom fallback");
  });
});

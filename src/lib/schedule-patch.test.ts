import { describe, expect, it } from "vitest";
import { validateSchedulePatch } from "./schedule-patch";

describe("validateSchedulePatch", () => {
  const base = {
    locked: false,
    start_at: "2026-07-04T09:00:00.000Z",
    end_at: "2026-07-04T10:00:00.000Z",
  };

  it("rejects locked items with 409", () => {
    expect(() =>
      validateSchedulePatch({ ...base, locked: true }, {}),
    ).toThrow(/locked/);
    try {
      validateSchedulePatch({ ...base, locked: true }, {});
    } catch (err) {
      expect((err as Error & { status?: number }).status).toBe(409);
    }
  });

  it("rejects end_at before or equal to start_at with 400", () => {
    expect(() =>
      validateSchedulePatch(base, {
        end_at: "2026-07-04T08:00:00.000Z",
      }),
    ).toThrow(/end_at must be after start_at/);
    try {
      validateSchedulePatch(base, {
        start_at: "2026-07-04T10:00:00.000Z",
        end_at: "2026-07-04T10:00:00.000Z",
      });
    } catch (err) {
      expect((err as Error & { status?: number }).status).toBe(400);
    }
  });

  it("returns resolved times for valid patch", () => {
    expect(
      validateSchedulePatch(base, {
        start_at: "2026-07-04T11:00:00.000Z",
        end_at: "2026-07-04T12:00:00.000Z",
      }),
    ).toEqual({
      startAt: "2026-07-04T11:00:00.000Z",
      endAt: "2026-07-04T12:00:00.000Z",
    });
  });
});

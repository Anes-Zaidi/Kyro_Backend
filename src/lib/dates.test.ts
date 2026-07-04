import { describe, expect, it } from "vitest";
import { dayBounds, dayBoundsInTimezone } from "./dates";

describe("dayBoundsInTimezone", () => {
  it("matches UTC dayBounds when timezone is UTC", () => {
    const utc = dayBounds("2026-07-04");
    const tz = dayBoundsInTimezone("2026-07-04", "UTC");
    expect(tz).toEqual(utc);
  });

  it("shifts bounds for positive UTC offset", () => {
    const utc = dayBounds("2026-07-04");
    const paris = dayBoundsInTimezone("2026-07-04", "Europe/Paris");

    expect(new Date(paris.start).getTime()).toBeLessThan(
      new Date(utc.start).getTime(),
    );
    expect(new Date(paris.end).getTime()).toBeLessThan(
      new Date(utc.end).getTime(),
    );
    expect(paris).not.toEqual(utc);
  });

  it("covers a full local calendar day", () => {
    const { start, end } = dayBoundsInTimezone("2026-07-04", "Europe/Paris");
    const spanMs =
      new Date(end).getTime() - new Date(start).getTime();
    expect(spanMs).toBeGreaterThanOrEqual(86_399_000);
    expect(spanMs).toBeLessThanOrEqual(86_400_000);
  });
});

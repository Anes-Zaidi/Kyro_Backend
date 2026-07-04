import { describe, expect, it } from "vitest";
import { buildGoogleEventBody } from "../../lib/google-event-body";

describe("buildGoogleEventBody", () => {
  it("includes timeZone on start and end", () => {
    const body = buildGoogleEventBody(
      "Deep work",
      "Focus time",
      "2026-07-04T09:00:00.000Z",
      "2026-07-04T10:30:00.000Z",
      "Europe/Rome",
    );
    expect(body.summary).toBe("Deep work");
    expect(body.start).toEqual({
      dateTime: "2026-07-04T09:00:00.000Z",
      timeZone: "Europe/Rome",
    });
    expect(body.end).toEqual({
      dateTime: "2026-07-04T10:30:00.000Z",
      timeZone: "Europe/Rome",
    });
  });

  it("defaults timeZone to UTC", () => {
    const body = buildGoogleEventBody(
      "Break",
      null,
      "2026-07-04T12:00:00.000Z",
      "2026-07-04T12:15:00.000Z",
      null,
    );
    expect(body.start.timeZone).toBe("UTC");
    expect(body.end.timeZone).toBe("UTC");
  });
});

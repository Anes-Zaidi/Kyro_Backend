import { describe, expect, it } from "vitest";
import {
  buildTodayTimeContext,
  dayBounds,
  dayBoundsInTimezone,
  normalizeClassifierDatetime,
  partitionScheduleByNow,
} from "./dates";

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

describe("partitionScheduleByNow", () => {
  const schedule = [
    {
      id: "past-1",
      title: "Morning Italian",
      start_at: "2026-07-05T06:00:00.000Z",
      end_at: "2026-07-05T07:00:00.000Z",
      status: "scheduled",
    },
    {
      id: "upcoming-1",
      title: "Afternoon review",
      start_at: "2026-07-05T12:30:00.000Z",
      end_at: "2026-07-05T13:30:00.000Z",
      status: "scheduled",
    },
    {
      id: "done-1",
      title: "Completed block",
      start_at: "2026-07-05T05:00:00.000Z",
      end_at: "2026-07-05T06:00:00.000Z",
      status: "completed",
    },
  ];

  it("splits scheduled items into past and upcoming at noon UTC", () => {
    const { schedulePast, scheduleUpcoming } = partitionScheduleByNow(
      schedule,
      "2026-07-05T12:00:00.000Z",
    );

    expect(schedulePast.map((item) => item.id)).toEqual(["past-1"]);
    expect(scheduleUpcoming.map((item) => item.id)).toEqual(["upcoming-1"]);
  });
});

describe("buildTodayTimeContext", () => {
  it("includes dayPart and schedule partitions", () => {
    const schedule = [
      {
        id: "past-1",
        title: "Morning block",
        start_at: "2026-07-05T06:00:00.000Z",
        end_at: "2026-07-05T07:00:00.000Z",
        status: "scheduled",
      },
    ];
    const noon = new Date("2026-07-05T12:00:00.000Z");

    const context = buildTodayTimeContext("UTC", schedule, noon);

    expect(context.dayPart).toBe("afternoon");
    expect(context.localDate).toBe("2026-07-05");
    expect(context.schedulePast).toHaveLength(1);
    expect(context.scheduleUpcoming).toHaveLength(0);
    expect(context.localTimeLabel).toMatch(/\d/);
  });
});

describe("normalizeClassifierDatetime", () => {
  it("expands date-only strings to 09:00 local", () => {
    const normalized = normalizeClassifierDatetime(
      "2026-07-06",
      "America/New_York",
    );
    expect(normalized).toBeTruthy();
    expect(normalized).toMatch(/2026-07-06T13:00:00.000Z/);
  });

  it("returns null for empty input", () => {
    expect(normalizeClassifierDatetime("", "UTC")).toBeNull();
  });
});

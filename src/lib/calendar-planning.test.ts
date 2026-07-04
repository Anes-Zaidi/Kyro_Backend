import { describe, expect, it } from "vitest";
import { filterAllDayEvents, formatEventNames } from "./calendar-planning";

describe("filterAllDayEvents", () => {
  it("keeps only is_all_day events", () => {
    const events = [
      {
        id: "1",
        title: "Italian practice",
        is_all_day: true,
        start_at: "2026-07-04T00:00:00.000Z",
        end_at: "2026-07-04T23:59:59.999Z",
      },
      {
        id: "2",
        title: "Meeting",
        is_all_day: false,
        start_at: "2026-07-04T10:00:00.000Z",
        end_at: "2026-07-04T11:00:00.000Z",
      },
    ] as Parameters<typeof filterAllDayEvents>[0];

    const allDay = filterAllDayEvents(events);
    expect(allDay).toHaveLength(1);
    expect(allDay[0].title).toBe("Italian practice");
  });
});

describe("formatEventNames", () => {
  it("quotes event titles", () => {
    const names = formatEventNames([
      { title: "Italian practice" },
    ] as Parameters<typeof formatEventNames>[0]);
    expect(names).toBe('"Italian practice"');
  });
});

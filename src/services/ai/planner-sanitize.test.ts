import { describe, expect, it } from "vitest";
import { sanitizePlanItems } from "./planner-sanitize";

describe("sanitizePlanItems", () => {
  const runId = "00000000-0000-4000-8000-000000000001";
  const validIds = new Set(["task-a"]);

  it("drops items with end_at <= start_at", () => {
    const items = sanitizePlanItems(
      [
        {
          title: "Bad",
          start_at: "2026-07-04T10:00:00.000Z",
          end_at: "2026-07-04T10:00:00.000Z",
        },
        {
          title: "Good",
          start_at: "2026-07-04T11:00:00.000Z",
          end_at: "2026-07-04T12:00:00.000Z",
        },
      ],
      validIds,
      runId,
    );
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Good");
  });

  it("clears invented task_id values", () => {
    const items = sanitizePlanItems(
      [
        {
          title: "Work",
          start_at: "2026-07-04T11:00:00.000Z",
          end_at: "2026-07-04T12:00:00.000Z",
          task_id: "fake-id",
        },
        {
          title: "Linked",
          start_at: "2026-07-04T13:00:00.000Z",
          end_at: "2026-07-04T14:00:00.000Z",
          task_id: "task-a",
        },
      ],
      validIds,
      runId,
    );
    expect(items[0].task_id).toBeNull();
    expect(items[1].task_id).toBe("task-a");
    expect(items.every((i) => i.planning_run_id === runId)).toBe(true);
  });

  it("keeps calendar_event_id only when approved", () => {
    const eventIds = new Set(["evt-1"]);
    const items = sanitizePlanItems(
      [
        {
          title: "Italian",
          start_at: "2026-07-04T14:00:00.000Z",
          end_at: "2026-07-04T15:00:00.000Z",
          calendar_event_id: "evt-1",
        },
        {
          title: "Fake event link",
          start_at: "2026-07-04T16:00:00.000Z",
          end_at: "2026-07-04T17:00:00.000Z",
          calendar_event_id: "evt-bogus",
        },
      ],
      validIds,
      runId,
      eventIds,
    );
    expect(items[0].calendar_event_id).toBe("evt-1");
    expect(items[1].calendar_event_id).toBeNull();
  });
});

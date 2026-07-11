import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../db/profile", () => ({
  getProfile: vi.fn(),
}));

vi.mock("../db/calendar", () => ({
  getDayEvents: vi.fn(),
}));

vi.mock("../db/schedule", () => ({
  getTodaySchedule: vi.fn(),
  cancelScheduleItems: vi.fn(),
  resolveScheduleItemIdsForLabel: vi.fn(),
}));

vi.mock("../ai/run-planning", () => ({
  runPlanningForUser: vi.fn(),
}));

import { getProfile } from "../db/profile";
import { getDayEvents } from "../db/calendar";
import { getTodaySchedule, cancelScheduleItems, resolveScheduleItemIdsForLabel } from "../db/schedule";
import { runPlanningForUser } from "../ai/run-planning";
import { runFollowUpAction } from "./handlers";

describe("runFollowUpAction partial success", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProfile).mockResolvedValue({
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
  });

  it("returns success with scheduleCount when planning throws but blocks exist", async () => {
    vi.mocked(getDayEvents).mockResolvedValue([]);
    vi.mocked(runPlanningForUser).mockRejectedValue(
      new Error("storeOpeningMessage failed"),
    );
    vi.mocked(getTodaySchedule).mockResolvedValue([
      { id: "block-1" },
    ] as Awaited<ReturnType<typeof getTodaySchedule>>);

    const result = await runFollowUpAction("user-1", "retry_plan");

    expect(result.planningError).toBeUndefined();
    expect(result.scheduleCount).toBe(1);
    expect(result.reply).toContain("1 block");
  });

  it("passes scheduleAllDayEventIds when converting all-day events", async () => {
    vi.mocked(getDayEvents).mockResolvedValue([
      {
        id: "evt-all-day",
        title: "30min-2h of italian",
        is_all_day: true,
        start_at: "2026-07-04T12:00:00.000Z",
        end_at: "2026-07-04T12:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getDayEvents>>);
    vi.mocked(runPlanningForUser).mockResolvedValue({
      mode: "daily",
      daysPlanned: 1,
      summary: "Balanced day",
      schedule: [{ id: "s1" }, { id: "s2" }],
      planning_run: { id: "run-1" },
    } as Awaited<ReturnType<typeof runPlanningForUser>>);

    const result = await runFollowUpAction("user-1", "convert_all_day_events");

    expect(runPlanningForUser).toHaveBeenCalledWith("user-1", {
      immediate: true,
      trigger: "user_request",
      scheduleAllDayEventIds: ["evt-all-day"],
      planningNote: undefined,
    });
    expect(result.scheduleCount).toBe(2);
    expect(result.reply).toContain("2 blocks");
  });
});

describe("runFollowUpAction missed item", () => {
  const payload = {
    label: "Italian",
    scheduleItemIds: ["sched-italian"],
    taskId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProfile).mockResolvedValue({
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
  });

  it("cancels items on missed_item_remove_yes", async () => {
    vi.mocked(resolveScheduleItemIdsForLabel).mockResolvedValue(["sched-italian"]);
    vi.mocked(cancelScheduleItems).mockResolvedValue([
      { id: "sched-italian" },
    ] as Awaited<ReturnType<typeof cancelScheduleItems>>);

    const result = await runFollowUpAction(
      "user-1",
      "missed_item_remove_yes",
      payload,
    );

    expect(cancelScheduleItems).toHaveBeenCalledWith("user-1", ["sched-italian"]);
    expect(result.reply).toContain("removed Italian");
  });

  it("returns reschedule follow-up on missed_item_remove_no", async () => {
    const result = await runFollowUpAction(
      "user-1",
      "missed_item_remove_no",
      payload,
    );

    expect(result.followUp?.id).toBe("missed_item_reschedule");
    expect(result.reply).toContain("keep Italian");
  });

  it("prompts for time on missed_item_reschedule_yes", async () => {
    const result = await runFollowUpAction(
      "user-1",
      "missed_item_reschedule_yes",
      payload,
    );

    expect(result.reply).toContain("When would work");
    expect(result.followUp).toBeUndefined();
  });

  it("keeps plan on missed_item_reschedule_no", async () => {
    const result = await runFollowUpAction(
      "user-1",
      "missed_item_reschedule_no",
      payload,
    );

    expect(result.reply).toContain("leave Italian as is");
  });
});

describe("runFollowUpAction bulk missed items", () => {
  const bulkPayload = {
    items: [
      { label: "Italian", scheduleItemIds: ["s1"] },
      { label: "Email", scheduleItemIds: ["s2"] },
      { label: "Workout", scheduleItemIds: ["s3"] },
      { label: "Reading", scheduleItemIds: ["s4"] },
    ],
    deferToTomorrow: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProfile).mockResolvedValue({
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
    vi.mocked(resolveScheduleItemIdsForLabel).mockImplementation(
      async (_userId, label, ids) => ids ?? [`sched-${label.toLowerCase()}`],
    );
    vi.mocked(cancelScheduleItems).mockResolvedValue([] as Awaited<
      ReturnType<typeof cancelScheduleItems>
    >);
  });

  it("cancels all bulk items and mentions tomorrow on yes", async () => {
    const startAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const endAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    vi.mocked(getTodaySchedule).mockResolvedValue([
      {
        id: "upcoming-1",
        title: "Afternoon review",
        start_at: startAt,
        end_at: endAt,
        status: "scheduled",
      },
    ] as Awaited<ReturnType<typeof getTodaySchedule>>);

    const result = await runFollowUpAction(
      "user-1",
      "missed_items_bulk_remove_yes",
      bulkPayload,
    );

    expect(cancelScheduleItems).toHaveBeenCalledWith("user-1", [
      "s1",
      "s2",
      "s3",
      "s4",
    ]);
    expect(result.reply).toContain("removed 4 blocks");
    expect(result.reply).toContain("tomorrow's plan");
    expect(result.planChanged).toBe(true);
    expect(result.followUp?.id).toBe("replan_remainder");
  });

  it("keeps all bulk items on no", async () => {
    const result = await runFollowUpAction(
      "user-1",
      "missed_items_bulk_remove_no",
      bulkPayload,
    );

    expect(result.reply).toContain("keep those 4 blocks");
  });
});

describe("runFollowUpAction replan remainder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProfile).mockResolvedValue({
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
  });

  it("runs planning on replan_remainder_yes", async () => {
    vi.mocked(runPlanningForUser).mockResolvedValue({
      mode: "daily",
      daysPlanned: 1,
      summary: "Afternoon reshaped",
      schedule: [{ id: "s1" }],
      planning_run: { id: "run-1" },
    } as Awaited<ReturnType<typeof runPlanningForUser>>);

    const result = await runFollowUpAction("user-1", "replan_remainder_yes");

    expect(runPlanningForUser).toHaveBeenCalledWith("user-1", {
      immediate: true,
      trigger: "user_request",
      scheduleAllDayEventIds: undefined,
      planningNote:
        "User cleared missed blocks; replan remaining time today from current local time.",
    });
    expect(result.reply).toContain("1 block");
  });

  it("keeps plan on replan_remainder_no", async () => {
    const result = await runFollowUpAction("user-1", "replan_remainder_no");
    expect(result.reply).toContain("keep the rest of today");
  });
});

describe("runFollowUpAction plan after unload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProfile).mockResolvedValue({
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
  });

  it("runs planning on plan_after_unload_yes", async () => {
    vi.mocked(getDayEvents).mockResolvedValue([]);
    vi.mocked(runPlanningForUser).mockResolvedValue({
      mode: "daily",
      daysPlanned: 1,
      summary: "Light afternoon",
      schedule: [{ id: "s1" }],
      planning_run: { id: "run-1" },
    } as Awaited<ReturnType<typeof runPlanningForUser>>);

    const result = await runFollowUpAction("user-1", "plan_after_unload_yes");

    expect(runPlanningForUser).toHaveBeenCalledWith("user-1", {
      immediate: true,
      trigger: "user_request",
      scheduleAllDayEventIds: undefined,
      planningNote: "User confirmed unload items; plan today around them.",
    });
    expect(result.reply).toContain("1 block");
  });

  it("blocks planning and offers all-day follow-up when all-day events exist", async () => {
    vi.mocked(getDayEvents).mockResolvedValue([
      {
        id: "evt-all-day",
        title: "Offsite",
        is_all_day: true,
        start_at: "2026-07-04T12:00:00.000Z",
        end_at: "2026-07-04T12:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getDayEvents>>);

    const result = await runFollowUpAction("user-1", "plan_after_unload_yes");

    expect(runPlanningForUser).not.toHaveBeenCalled();
    expect(result.followUp?.id).toBe("all_day_blocks_planning");
  });

  it("keeps plan on plan_after_unload_no", async () => {
    const result = await runFollowUpAction("user-1", "plan_after_unload_no");
    expect(result.reply).toContain("leave today's plan as is");
  });
});

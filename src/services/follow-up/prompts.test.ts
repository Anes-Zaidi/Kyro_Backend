import { describe, expect, it } from "vitest";
import {
  buildMissedItemRemoveFollowUp,
  buildMissedItemRescheduleFollowUp,
  buildMissedItemsBulkRemoveFollowUp,
  buildReplanRemainderFollowUp,
} from "./prompts";

describe("missed item follow-up builders", () => {
  const item = {
    label: "Italian",
    scheduleItemIds: ["sched-1"],
    taskId: "task-1",
  };

  it("buildMissedItemRemoveFollowUp includes question and payload", () => {
    const followUp = buildMissedItemRemoveFollowUp(item);
    expect(followUp.id).toBe("missed_item_remove");
    expect(followUp.question).toContain("Italian");
    expect(followUp.options).toHaveLength(2);
    expect(followUp.options[0].payload).toEqual({
      label: "Italian",
      scheduleItemIds: ["sched-1"],
      taskId: "task-1",
    });
  });

  it("buildMissedItemRescheduleFollowUp includes question and payload", () => {
    const followUp = buildMissedItemRescheduleFollowUp(item);
    expect(followUp.id).toBe("missed_item_reschedule");
    expect(followUp.question).toContain("Italian");
    expect(followUp.options[1].label).toContain("leave as is");
  });

  it("buildMissedItemsBulkRemoveFollowUp includes count and defer note", () => {
    const items = [
      { label: "Italian", scheduleItemIds: ["s1"] },
      { label: "Email landlord", scheduleItemIds: ["s2"] },
      { label: "Workout", scheduleItemIds: ["s3"] },
      { label: "Reading", scheduleItemIds: ["s4"] },
    ];
    const followUp = buildMissedItemsBulkRemoveFollowUp(items, true);

    expect(followUp.id).toBe("missed_items_bulk_remove");
    expect(followUp.question).toContain("Remove 4 blocks");
    expect(followUp.question).toContain("tomorrow's plan");
    expect(followUp.options[0].action).toBe("missed_items_bulk_remove_yes");
  });

  it("buildReplanRemainderFollowUp offers replan chip", () => {
    const followUp = buildReplanRemainderFollowUp();
    expect(followUp.id).toBe("replan_remainder");
    expect(followUp.options[0].action).toBe("replan_remainder_yes");
  });
});

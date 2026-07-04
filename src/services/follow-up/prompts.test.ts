import { describe, expect, it } from "vitest";
import {
  buildMissedItemRemoveFollowUp,
  buildMissedItemRescheduleFollowUp,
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
});

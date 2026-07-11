import { describe, expect, it } from "vitest";
import { findFollowUpAction, FOLLOW_UP_PROMPT_IDS } from "./follow-up";

describe("findFollowUpAction", () => {
  it("maps all-day prompt options", () => {
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.ALL_DAY_BLOCKS, "yes_convert"),
    ).toBe("convert_all_day_events");
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.ALL_DAY_BLOCKS, "keep_all_day"),
    ).toBe("keep_all_day_events");
  });

  it("maps empty plan prompt options", () => {
    expect(findFollowUpAction(FOLLOW_UP_PROMPT_IDS.EMPTY_PLAN, "retry")).toBe(
      "retry_plan",
    );
    expect(findFollowUpAction(FOLLOW_UP_PROMPT_IDS.EMPTY_PLAN, "keep")).toBe(
      "dismiss_plan",
    );
  });

  it("maps missed item remove prompt options", () => {
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_REMOVE, "yes_remove"),
    ).toBe("missed_item_remove_yes");
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_REMOVE, "no_keep"),
    ).toBe("missed_item_remove_no");
  });

  it("maps missed item reschedule prompt options", () => {
    expect(
      findFollowUpAction(
        FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_RESCHEDULE,
        "yes_reschedule",
      ),
    ).toBe("missed_item_reschedule_yes");
    expect(
      findFollowUpAction(
        FOLLOW_UP_PROMPT_IDS.MISSED_ITEM_RESCHEDULE,
        "no_keep",
      ),
    ).toBe("missed_item_reschedule_no");
  });

  it("maps plan after unload prompt options", () => {
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.PLAN_AFTER_UNLOAD, "yes_plan"),
    ).toBe("plan_after_unload_yes");
    expect(
      findFollowUpAction(FOLLOW_UP_PROMPT_IDS.PLAN_AFTER_UNLOAD, "not_yet"),
    ).toBe("plan_after_unload_no");
  });

  it("returns null for unknown", () => {
    expect(findFollowUpAction("unknown", "nope")).toBeNull();
  });
});

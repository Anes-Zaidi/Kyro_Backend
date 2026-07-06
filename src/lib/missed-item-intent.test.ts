import { describe, expect, it } from "vitest";
import {
  detectBulkMissedReport,
  detectMissedItemReport,
  detectRejectedTimeSlot,
  extractLabelFromTimeProposal,
} from "./missed-item-intent";

describe("detectMissedItemReport", () => {
  it("detects 'I missed my Italian'", () => {
    expect(detectMissedItemReport("I missed my Italian")).toEqual({
      label: "Italian",
    });
  });

  it("detects 'missed italian lesson today'", () => {
    expect(detectMissedItemReport("missed italian lesson today")).toEqual({
      label: "Italian lesson",
    });
  });

  it("returns null for unrelated messages", () => {
    expect(detectMissedItemReport("plan my day")).toBeNull();
  });
});

describe("detectRejectedTimeSlot", () => {
  it("detects no to a time proposal", () => {
    expect(
      detectRejectedTimeSlot(
        "no",
        "How about Italian at 12:15?",
      ),
    ).toBe(true);
  });

  it("ignores no without time context", () => {
    expect(detectRejectedTimeSlot("no", "Good morning!")).toBe(false);
  });
});

describe("extractLabelFromTimeProposal", () => {
  it("extracts label from how-about proposal", () => {
    expect(
      extractLabelFromTimeProposal("How about Italian at 12:15?"),
    ).toBe("Italian");
  });
});

describe("detectBulkMissedReport", () => {
  it("detects skipped what was programmed", () => {
    expect(
      detectBulkMissedReport(
        "I skipped what was programmed this morning because the AC guy came",
      ),
    ).toEqual({ deferToTomorrow: false });
  });

  it("detects handle tomorrow with skip context", () => {
    expect(
      detectBulkMissedReport(
        "I skipped everything before noon, handle tomorrow",
      ),
    ).toEqual({ deferToTomorrow: true });
  });

  it("detects missed most of the morning", () => {
    expect(
      detectBulkMissedReport("I missed most of the morning"),
    ).toEqual({ deferToTomorrow: false });
  });

  it("returns null for unrelated messages", () => {
    expect(detectBulkMissedReport("plan my day")).toBeNull();
  });
});

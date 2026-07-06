import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/supabase", () => ({
  supabaseAdmin: { from: vi.fn() },
}));

import { buildClassifierUserMessage } from "./classifier";

describe("buildClassifierUserMessage", () => {
  it("includes current local time, date, and timezone", () => {
    const message = buildClassifierUserMessage(
      "tomorrow I have to pick up dry cleaning",
      [{ title: "Personal" }],
      "America/New_York",
    );

    expect(message).toContain("Current local time:");
    expect(message).toContain("Today's date:");
    expect(message).toContain("Timezone: America/New_York");
    expect(message).toContain("- Personal");
    expect(message).toContain("tomorrow I have to pick up dry cleaning");
  });
});

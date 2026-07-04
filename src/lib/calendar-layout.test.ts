import { describe, expect, it } from "vitest";
import { layoutOverlapping } from "./calendar-layout";

describe("layoutOverlapping", () => {
  it("assigns side-by-side columns for overlapping events", () => {
    const base = new Date("2026-07-04T09:00:00").getTime();
    const hour = 60 * 60 * 1000;
    const layout = layoutOverlapping([
      { id: "a", startMs: base, endMs: base + hour },
      { id: "b", startMs: base + 30 * 60 * 1000, endMs: base + 2 * hour },
      { id: "c", startMs: base + 2 * hour, endMs: base + 3 * hour },
    ]);

    const a = layout.find((l) => l.id === "a")!;
    const b = layout.find((l) => l.id === "b")!;
    const c = layout.find((l) => l.id === "c")!;

    expect(a.columns).toBe(2);
    expect(b.columns).toBe(2);
    expect(a.column).not.toBe(b.column);
    expect(c.columns).toBe(1);
    expect(c.column).toBe(0);
  });
});

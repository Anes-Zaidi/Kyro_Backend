import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../../lib/supabase", () => ({
  supabaseAdmin: { from: vi.fn() },
}));

vi.mock("./schedule", () => ({
  cancelScheduleItems: vi.fn(),
}));

import { supabaseAdmin } from "../../lib/supabase";
import { cancelScheduleItems } from "./schedule";
import { deleteGoal } from "./goals";

function chain(resolved: unknown) {
  const promise = Promise.resolve(resolved);
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.in = vi.fn(() => builder);
  builder.update = vi.fn(() => builder);
  builder.delete = vi.fn(() => builder);
  builder.order = vi.fn(() => builder);
  builder.maybeSingle = vi.fn(() => promise);
  builder.single = vi.fn(() => promise);
  builder.then = promise.then.bind(promise);
  builder.catch = promise.catch.bind(promise);
  return builder;
}

describe("deleteGoal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects inbox goal deletion", async () => {
    vi.mocked(supabaseAdmin.from).mockImplementation((table: string) => {
      if (table === "goals") {
        return chain({
          data: [
            {
              id: "inbox-1",
              title: "Inbox",
              milestones: [],
            },
          ],
          error: null,
        }) as never;
      }
      return chain({ data: null, error: null }) as never;
    });

    await expect(deleteGoal("user-1", "inbox-1")).rejects.toThrow(
      "Inbox goal cannot be deleted",
    );
  });

  it("cancels schedule items and deletes milestones/tasks", async () => {
    vi.mocked(supabaseAdmin.from).mockImplementation((table: string) => {
      switch (table) {
        case "goals":
          return chain({
            data: [
              {
                id: "goal-1",
                title: "Learn Italian",
                milestones: [
                  {
                    id: "ms-1",
                    tasks: [{ id: "task-1" }, { id: "task-2" }],
                  },
                ],
              },
            ],
            error: null,
          }) as never;
        case "schedule_items":
          return chain({
            data: [{ id: "sched-1" }, { id: "sched-2" }],
            error: null,
          }) as never;
        case "tasks":
        case "milestones":
        case "brain_dump_items":
        case "ideas":
        case "reminders":
        case "journal_entries":
          return chain({ data: null, error: null }) as never;
        default:
          return chain({ data: null, error: null }) as never;
      }
    });

    vi.mocked(cancelScheduleItems).mockResolvedValue([] as never);

    const result = await deleteGoal("user-1", "goal-1");

    expect(cancelScheduleItems).toHaveBeenCalledWith("user-1", [
      "sched-1",
      "sched-2",
    ]);
    expect(result).toEqual({ id: "goal-1" });
  });
});

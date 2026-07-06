import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../../lib/supabase", () => ({
  supabaseAdmin: { from: vi.fn() },
}));

vi.mock("../db/tasks", () => ({
  createTask: vi.fn(),
}));

vi.mock("../db/goals", () => ({
  getGoals: vi.fn(),
  createGoal: vi.fn(),
}));

vi.mock("../db/profile", () => ({
  getProfile: vi.fn(),
  upsertProfile: vi.fn(),
}));

vi.mock("../db/brain_dump_items", () => ({
  setItemActionStatus: vi.fn(),
}));

import { createTask } from "../db/tasks";
import { applyBrainDumpItemConfirm } from "./brain-dump-router";
import { setItemActionStatus } from "../db/brain_dump_items";

describe("applyBrainDumpItemConfirm task deadline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createTask).mockResolvedValue({
      id: "task-1",
      title: "Pick up dry cleaning",
    } as Awaited<ReturnType<typeof createTask>>);
    vi.mocked(setItemActionStatus).mockResolvedValue({} as Awaited<
      ReturnType<typeof setItemActionStatus>
    >);
  });

  it("passes suggest_reminder_at as task deadline on confirm", async () => {
    const deadline = "2026-07-06T13:00:00.000Z";

    await applyBrainDumpItemConfirm("user-1", {
      id: "item-1",
      action_status: "pending",
      classification: "task",
      content: "tomorrow I have to pick up dry cleaning",
      suggested_title: "Pick up dry cleaning",
      suggest_reminder_at: deadline,
      suggested_goal_id: "goal-1",
    } as Parameters<typeof applyBrainDumpItemConfirm>[1]);

    expect(createTask).toHaveBeenCalledWith("user-1", {
      goal_id: "goal-1",
      title: "Pick up dry cleaning",
      deadline,
    });
  });
});

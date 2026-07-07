import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./llm")>();
  return {
    ...actual,
    callLlmJson: vi.fn(),
  };
});

vi.mock("../db/goals", () => ({
  getGoals: vi.fn(),
}));

vi.mock("../db/profile", () => ({
  getProfile: vi.fn(),
}));

import { callLlmJson } from "./llm";
import { getGoals } from "../db/goals";
import { getProfile } from "../db/profile";
import {
  DEFAULT_DECOMPOSE_INTAKE,
  generateGoalDecomposeQuestions,
} from "./goal-decompose-intake";

describe("generateGoalDecomposeQuestions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getGoals).mockResolvedValue([
      {
        id: "goal-1",
        title: "Learn Italian",
        why: "Travel",
        target_date: null,
        life_area: { id: "la-1", name: "Personal", color: null, icon: null },
        milestones: [],
      },
    ] as unknown as Awaited<ReturnType<typeof getGoals>>);
    vi.mocked(getProfile).mockResolvedValue({
      planning_style: "balanced",
      timezone: "Europe/Rome",
    } as Awaited<ReturnType<typeof getProfile>>);
  });

  it("returns LLM-generated intake questions", async () => {
    vi.mocked(callLlmJson).mockResolvedValue({
      intro: "Let's tailor your Italian roadmap.",
      questions: [
        {
          id: "experience",
          question: "How much Italian do you know?",
          options: [
            { id: "none", label: "None" },
            { id: "basics", label: "Basics" },
          ],
          allow_free_text: true,
        },
        {
          id: "focus",
          question: "What matters most first?",
          options: [
            { id: "speaking", label: "Speaking" },
            { id: "reading", label: "Reading" },
          ],
          allow_free_text: true,
        },
      ],
    });

    const result = await generateGoalDecomposeQuestions("user-1", "goal-1", {
      weekly_hours: "~5h/week",
    });

    expect(result.intro).toContain("Italian");
    expect(result.questions).toHaveLength(2);
    expect(callLlmJson).toHaveBeenCalledWith(
      expect.any(Array),
      expect.anything(),
      expect.objectContaining({
        userId: "user-1",
        action: "goal_decompose_intake",
      }),
    );
  });

  it("falls back when LLM fails", async () => {
    vi.mocked(callLlmJson).mockRejectedValue(
      new Error("No valid JSON matching schema."),
    );

    const result = await generateGoalDecomposeQuestions("user-1", "goal-1", {
      weekly_hours: "~2h/week",
    });

    expect(result).toEqual(DEFAULT_DECOMPOSE_INTAKE);
  });

  it("rethrows transient network errors instead of using fallback", async () => {
    const networkErr = new TypeError("terminated") as TypeError & {
      cause: { code: string };
    };
    networkErr.cause = { code: "ECONNRESET" };
    vi.mocked(callLlmJson).mockRejectedValue(networkErr);

    await expect(
      generateGoalDecomposeQuestions("user-1", "goal-1", {
        weekly_hours: "~2h/week",
      }),
    ).rejects.toThrow(
      "Kyro could not reach the AI service. Check your connection and try again.",
    );
  });
});

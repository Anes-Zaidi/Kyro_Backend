import { describe, expect, it } from "vitest";
import {
  BaselineDecomposeSchema,
  DecomposeGoalSchema,
  FollowUpAnswerSchema,
  formatFollowUpAnswers,
} from "../schemas/goal-decompose";

describe("goal decompose schemas", () => {
  it("accepts valid baseline intake body", () => {
    const parsed = BaselineDecomposeSchema.parse({
      target_date: "2026-12-01T12:00:00.000Z",
      weekly_hours: "~5h/week",
      obstacle: "limited mornings",
      notes: "prefer weekends",
    });
    expect(parsed.weekly_hours).toBe("~5h/week");
  });

  it("rejects follow-up answer without chip or text", () => {
    expect(() =>
      FollowUpAnswerSchema.parse({
        question_id: "starting_point",
      }),
    ).toThrow();
  });

  it("accepts chip-only follow-up answer", () => {
    const parsed = FollowUpAnswerSchema.parse({
      question_id: "starting_point",
      selected_option_id: "from_scratch",
      selected_option_label: "Starting from scratch",
    });
    expect(parsed.selected_option_id).toBe("from_scratch");
  });

  it("accepts text-only follow-up answer", () => {
    const parsed = FollowUpAnswerSchema.parse({
      question_id: "starting_point",
      free_text: "I studied a bit in college",
    });
    expect(parsed.free_text).toContain("college");
  });

  it("accepts decompose body with follow-up answers", () => {
    const parsed = DecomposeGoalSchema.parse({
      weekly_hours: "~2h/week",
      follow_up_answers: [
        {
          question_id: "success_looks_like",
          question: "What would success look like?",
          selected_option_id: "habit",
          selected_option_label: "A steady habit",
          free_text: "15 minutes daily",
        },
      ],
    });
    expect(parsed.follow_up_answers).toHaveLength(1);
  });
});

describe("formatFollowUpAnswers", () => {
  it("formats question, choice, and free text for the decompose prompt", () => {
    const summary = formatFollowUpAnswers([
      {
        question_id: "experience",
        question: "How much Italian do you know?",
        selected_option_id: "basics",
        selected_option_label: "Basics",
        free_text: "Forgot most of it",
      },
    ]);

    expect(summary).toContain("Question: How much Italian do you know?");
    expect(summary).toContain("Choice: Basics");
    expect(summary).toContain("Details: Forgot most of it");
  });

  it("returns empty string when no follow-ups", () => {
    expect(formatFollowUpAnswers(undefined)).toBe("");
    expect(formatFollowUpAnswers([])).toBe("");
  });
});

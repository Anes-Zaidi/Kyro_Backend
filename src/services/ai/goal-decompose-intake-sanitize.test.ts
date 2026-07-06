import { describe, expect, it } from "vitest";
import { GoalDecomposeIntakeSchema } from "../../schemas/goal-decompose";
import {
  SAMPLE_LOOSE_INTAKE,
  GoalDecomposeIntakeLlmSchema,
  normalizeGoalDecomposeIntake,
} from "./goal-decompose-intake-sanitize";

describe("goal decompose intake sanitize", () => {
  it("rejects strict schema when allow_free_text is omitted", () => {
    expect(() => GoalDecomposeIntakeSchema.parse(SAMPLE_LOOSE_INTAKE)).toThrow();
  });

  it("normalizes LLM output missing allow_free_text", () => {
    const normalized = normalizeGoalDecomposeIntake(SAMPLE_LOOSE_INTAKE);
    expect(normalized.questions).toHaveLength(3);
    expect(normalized.questions.every((q) => q.allow_free_text)).toBe(true);
    expect(normalized.questions[0].id).toBe("mvp_completion_status");
  });

  it("parses via lenient LLM schema transform", () => {
    const parsed = GoalDecomposeIntakeLlmSchema.parse({
      ...SAMPLE_LOOSE_INTAKE,
      questions: [
        ...SAMPLE_LOOSE_INTAKE.questions,
        {
          id: "extra_one",
          question: "Extra question?",
          options: [
            { id: "yes", label: "Yes" },
            { id: "no", label: "No" },
          ],
        },
        {
          id: "extra_two",
          question: "Another extra?",
          options: [
            { id: "a", label: "A" },
            { id: "b", label: "B" },
          ],
        },
      ],
    });

    expect(parsed.questions).toHaveLength(4);
  });
});

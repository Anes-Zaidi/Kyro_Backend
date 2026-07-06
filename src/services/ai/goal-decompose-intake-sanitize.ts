import { z } from "zod";
import {
  GoalDecomposeIntakeSchema,
  type GoalDecomposeIntakeResponse,
} from "../../schemas/goal-decompose";

const RawOptionSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  label: z.string().min(1),
});

const RawQuestionSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  question: z.string().min(1),
  options: z.array(RawOptionSchema),
  allow_free_text: z.coerce.boolean().optional(),
});

const RawIntakeSchema = z.object({
  intro: z.string().min(1),
  questions: z.array(RawQuestionSchema).min(1),
});

export function normalizeGoalDecomposeIntake(
  raw: z.infer<typeof RawIntakeSchema>,
): GoalDecomposeIntakeResponse {
  const questions = raw.questions
    .slice(0, 4)
    .map((question) => ({
      id: question.id.trim(),
      question: question.question.trim(),
      options: question.options
        .slice(0, 6)
        .map((option) => ({
          id: option.id.trim(),
          label: option.label.trim(),
        }))
        .filter((option) => option.id.length > 0 && option.label.length > 0),
      allow_free_text: question.allow_free_text ?? true,
    }))
    .filter((question) => question.options.length >= 2);

  if (questions.length < 2) {
    throw new Error("Not enough valid intake questions after normalization");
  }

  const normalized = GoalDecomposeIntakeSchema.parse({
    intro: raw.intro.trim(),
    questions,
  });

  // #region agent log
  fetch("http://127.0.0.1:7369/ingest/12e774e5-3e8a-47a1-9802-cf9a8287579f", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "b55f9f",
    },
    body: JSON.stringify({
      sessionId: "b55f9f",
      runId: "intake-normalize",
      hypothesisId: "H1-H3",
      location: "goal-decompose-intake-sanitize.ts:normalizeGoalDecomposeIntake",
      message: "Normalized goal decompose intake",
      data: {
        rawQuestionCount: raw.questions.length,
        normalizedQuestionCount: normalized.questions.length,
        defaultedAllowFreeText: raw.questions.filter(
          (q) => q.allow_free_text == null,
        ).length,
        droppedLowOptionQuestions:
          raw.questions.slice(0, 4).length - questions.length,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  return normalized;
}

export const GoalDecomposeIntakeLlmSchema = RawIntakeSchema.transform(
  normalizeGoalDecomposeIntake,
);

/** Sample shape matching a common LLM response that fails strict parsing. */
export const SAMPLE_LOOSE_INTAKE = {
  intro:
    "Great, aiming for that first paying customer is an exciting milestone! A few more details will help shape a clear roadmap.",
  questions: [
    {
      id: "mvp_completion_status",
      question:
        "Which parts of your MVP are already functional and which still need work?",
      options: [
        { id: "core_features_done", label: "Core features ready" },
        { id: "ui_ux_needs_refine", label: "UI/UX polish" },
        { id: "backend_stability", label: "Backend stability" },
      ],
    },
    {
      id: "marketing_start",
      question: "What marketing have you tried so far?",
      options: [
        { id: "none_yet", label: "Nothing yet" },
        { id: "some_outreach", label: "Some outreach" },
      ],
    },
    {
      id: "customer_type",
      question: "Who is your first paying customer?",
      options: [
        { id: "b2b", label: "Businesses" },
        { id: "b2c", label: "Consumers" },
      ],
    },
  ],
};

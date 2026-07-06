import { z } from "zod";

export const BaselineDecomposeSchema = z.object({
  target_date: z.string().datetime().nullish(),
  weekly_hours: z.string().nullish(),
  obstacle: z.string().nullish(),
  notes: z.string().nullish(),
});

export const FollowUpAnswerSchema = z
  .object({
    question_id: z.string().min(1),
    question: z.string().optional(),
    selected_option_id: z.string().optional(),
    selected_option_label: z.string().optional(),
    free_text: z.string().optional(),
  })
  .refine(
    (answer) =>
      (answer.selected_option_id != null &&
        answer.selected_option_id.length > 0) ||
      (answer.free_text != null && answer.free_text.trim().length > 0),
    {
      message: "Each follow-up answer needs a chip selection or free text",
    },
  );

export const DecomposeGoalSchema = BaselineDecomposeSchema.extend({
  follow_up_answers: z.array(FollowUpAnswerSchema).optional(),
});

export type BaselineDecomposeInput = z.infer<typeof BaselineDecomposeSchema>;
export type FollowUpAnswerInput = z.infer<typeof FollowUpAnswerSchema>;
export type DecomposeGoalInput = z.infer<typeof DecomposeGoalSchema>;

export const IntakeQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
      }),
    )
    .min(2)
    .max(6),
  allow_free_text: z.boolean(),
});

export const GoalDecomposeIntakeSchema = z.object({
  intro: z.string().min(1),
  questions: z.array(IntakeQuestionSchema).min(2).max(4),
});

export type GoalDecomposeIntakeResponse = z.infer<
  typeof GoalDecomposeIntakeSchema
>;

export function formatFollowUpAnswers(
  answers: DecomposeGoalInput["follow_up_answers"],
): string {
  if (!answers?.length) return "";

  return answers
    .map((answer) => {
      const question =
        answer.question?.trim() || answer.question_id;
      const lines = [`Question: ${question}`];
      if (answer.selected_option_label?.trim()) {
        lines.push(`Choice: ${answer.selected_option_label.trim()}`);
      } else if (answer.selected_option_id?.trim()) {
        lines.push(`Choice id: ${answer.selected_option_id.trim()}`);
      }
      if (answer.free_text?.trim()) {
        lines.push(`Details: ${answer.free_text.trim()}`);
      }
      return lines.join("\n");
    })
    .join("\n\n");
}

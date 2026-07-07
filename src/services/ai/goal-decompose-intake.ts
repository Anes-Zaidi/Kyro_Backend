import { callLlmJson } from "./llm";
import {
  isLlmParseError,
  isTransientFetchError,
} from "../../lib/llm-errors";
import { GOAL_DECOMPOSER_INTAKE_PROMPT, GOAL_DECOMPOSER_INTAKE_RETRY_HINT } from "../../prompts/goal-decomposer-intake";
import { getGoals } from "../db/goals";
import { getProfile } from "../db/profile";
import {
  type BaselineDecomposeInput,
  type GoalDecomposeIntakeResponse,
} from "../../schemas/goal-decompose";
import { GoalDecomposeIntakeLlmSchema } from "./goal-decompose-intake-sanitize";

export const DEFAULT_DECOMPOSE_INTAKE: GoalDecomposeIntakeResponse = {
  intro:
    "A few quick questions so Kyro can shape a roadmap that fits you.",
  questions: [
    {
      id: "starting_point",
      question: "Where are you starting from?",
      options: [
        { id: "from_scratch", label: "Starting from scratch" },
        { id: "some_progress", label: "Some progress already" },
        { id: "restarting", label: "Restarting after a break" },
      ],
      allow_free_text: true,
    },
    {
      id: "success_looks_like",
      question: "What would success look like?",
      options: [
        { id: "concrete_skill", label: "A concrete skill or deliverable" },
        { id: "steady_habit", label: "A steady habit" },
        { id: "event_outcome", label: "A specific event or outcome" },
      ],
      allow_free_text: true,
    },
  ],
};

async function loadGoalContext(userId: string, goalId: string) {
  const goals = await getGoals(userId);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) {
    throw new Error("Goal not found");
  }
  const profile = await getProfile(userId);
  return { goal, profile };
}

export async function generateGoalDecomposeQuestions(
  userId: string,
  goalId: string,
  answers: BaselineDecomposeInput,
): Promise<GoalDecomposeIntakeResponse> {
  const { goal, profile } = await loadGoalContext(userId, goalId);

  const context = {
    goal: {
      title: goal.title,
      why: goal.why,
      target_date: goal.target_date,
      life_area: goal.life_area,
    },
    baseline_answers: answers,
    profile: profile
      ? {
          planning_style: profile.planning_style,
          timezone: profile.timezone,
        }
      : null,
  };

  try {
    return await callLlmJson(
      [
        { role: "system", content: GOAL_DECOMPOSER_INTAKE_PROMPT },
        {
          role: "user",
          content: `${JSON.stringify(context)}\n\nReturn JSON with only "intro" and "questions" keys.`,
        },
      ],
      GoalDecomposeIntakeLlmSchema,
      {
        userId,
        action: "goal_decompose_intake",
        schemaRetryHint: GOAL_DECOMPOSER_INTAKE_RETRY_HINT,
      },
    );
  } catch (err) {
    const useFallback = isLlmParseError(err);

    if (!useFallback) {
      if (isTransientFetchError(err)) {
        throw new Error(
          "Kyro could not reach the AI service. Check your connection and try again.",
        );
      }
      throw err;
    }

    console.warn("[goal-decompose-intake] LLM failed, using fallback:", err);
    return DEFAULT_DECOMPOSE_INTAKE;
  }
}

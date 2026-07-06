import { z } from "zod";
import { callLlmJson } from "./llm";
import { GOAL_DECOMPOSER_PROMPT } from "../../prompts/goal-decomposer";
import type { DecomposeGoalInput } from "../../schemas/goal-decompose";
import { formatFollowUpAnswers } from "../../schemas/goal-decompose";
import { getGoals, updateGoal } from "../db/goals";
import { getProfile } from "../db/profile";
import { createMilestone, getMilestones } from "../db/milestones";
import { supabaseAdmin } from "../../lib/supabase";

const DecomposeSchema = z.object({
  milestones: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().optional().default(""),
      display_order: z.number().int().min(0).optional().default(0),
      deadline: z.string().optional().default(""),
      tasks: z.array(
        z.object({
          title: z.string().min(1),
          estimated_minutes: z.number().int().min(5).max(480).optional().default(30),
          importance: z.number().int().min(1).max(5).optional().default(3),
          deadline: z.string().optional().default(""),
        }),
      ),
    }),
  ),
});

export type DecomposeAnswers = DecomposeGoalInput;

function isReplaceableOnly(
  milestones: { id: string; title: string }[],
): boolean {
  if (milestones.length === 0) return true;
  if (milestones.length === 1 && milestones[0].title === "Tasks") return true;
  return false;
}

async function clearReplaceableMilestones(
  milestones: { id: string; title: string }[],
) {
  for (const m of milestones) {
    if (milestones.length === 1 && m.title === "Tasks") {
      await supabaseAdmin.from("tasks").delete().eq("milestone_id", m.id);
      await supabaseAdmin.from("milestones").delete().eq("id", m.id);
    }
  }
}

export async function decomposeGoal(
  userId: string,
  goalId: string,
  answers: DecomposeAnswers,
) {
  const goals = await getGoals(userId);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) {
    throw new Error("Goal not found");
  }

  const existing = await getMilestones(userId, goalId);
  if (!isReplaceableOnly(existing)) {
    const err = new Error(
      "This goal already has milestones. Edit manually or ask Kyro on Today.",
    );
    (err as Error & { status: number }).status = 409;
    throw err;
  }

  if (answers.target_date) {
    await updateGoal(userId, goalId, { target_date: answers.target_date });
    goal.target_date = answers.target_date;
  }

  const profile = await getProfile(userId);

  const context = {
    goal: {
      title: goal.title,
      why: goal.why,
      target_date: goal.target_date,
      life_area: goal.life_area,
    },
    baseline_answers: {
      target_date: answers.target_date,
      weekly_hours: answers.weekly_hours,
      obstacle: answers.obstacle,
      notes: answers.notes,
    },
    follow_up_answers: answers.follow_up_answers ?? [],
    follow_up_summary: formatFollowUpAnswers(answers.follow_up_answers),
    profile: profile
      ? {
          planning_style: profile.planning_style,
          preferred_work_start: profile.preferred_work_start,
          preferred_work_end: profile.preferred_work_end,
        }
      : null,
  };

  const result = await callLlmJson(
    [
      { role: "system", content: GOAL_DECOMPOSER_PROMPT },
      { role: "user", content: JSON.stringify(context) },
    ],
    DecomposeSchema,
    { userId, action: "goal_decompose" },
  );

  await clearReplaceableMilestones(existing);

  let tasksCreated = 0;
  const sorted = [...result.milestones].sort(
    (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0),
  );

  for (let i = 0; i < sorted.length; i++) {
    const ms = sorted[i];
    const milestone = await createMilestone(userId, goalId, {
      title: ms.title,
      description: ms.description || null,
      display_order: ms.display_order ?? i,
      deadline: ms.deadline && ms.deadline.length > 0 ? ms.deadline : null,
      status: i === 0 ? "in_progress" : "pending",
    });

    for (const task of ms.tasks) {
      const { error } = await supabaseAdmin.from("tasks").insert({
        milestone_id: milestone.id,
        title: task.title,
        estimated_minutes: task.estimated_minutes,
        importance: task.importance,
        deadline:
          task.deadline && task.deadline.length > 0 ? task.deadline : null,
        status: "pending",
      });
      if (error) throw error;
      tasksCreated++;
    }
  }

  const refreshed = await getGoals(userId);
  const updatedGoal = refreshed.find((g) => g.id === goalId)!;

  return {
    goal: updatedGoal,
    milestones_created: sorted.length,
    tasks_created: tasksCreated,
  };
}

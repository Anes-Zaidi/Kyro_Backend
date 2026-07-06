import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createGoal,
  deleteGoal,
  getGoals,
  isInboxGoal,
  updateGoal,
} from "../services/db/goals";
import { generateGoalDecomposeQuestions } from "../services/ai/goal-decompose-intake";
import { decomposeGoal } from "../services/ai/goal-decomposer";
import {
  BaselineDecomposeSchema,
  DecomposeGoalSchema,
} from "../schemas/goal-decompose";

export const goalsRouter = Router();
goalsRouter.use(requireAuth);

const CreateGoalSchema = z.object({
  title: z.string().trim().min(1, "Goal title is required"),
  why: z.string().trim().nullish(),
  description: z.string().trim().nullish(),
  priority: z.number().int().min(1).max(5).optional(),
  target_date: z.string().datetime().nullish(),
  life_area_id: z.string().uuid().nullish(),
});

const UpdateGoalSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    why: z.string().trim().nullish(),
    description: z.string().trim().nullish(),
    priority: z.number().int().min(1).max(5).optional(),
    target_date: z.string().datetime().nullish(),
    life_area_id: z.string().uuid().nullish(),
    status: z.enum(["active", "paused", "completed", "archived"]).optional(),
  })
  .partial();

goalsRouter.get(
  "/",
  ah(async (req, res) => {
    const goals = (await getGoals(req.user!.id)).filter(
      (goal) => !isInboxGoal(goal),
    );
    res.json({ goals });
  }),
);

goalsRouter.post(
  "/",
  ah(async (req, res) => {
    const parsed = CreateGoalSchema.parse(req.body ?? {});
    const goal = await createGoal(req.user!.id, {
      title: parsed.title,
      why: parsed.why ?? null,
      description: parsed.description ?? null,
      priority: parsed.priority ?? 3,
      target_date: parsed.target_date ?? null,
      life_area_id: parsed.life_area_id ?? null,
      status: "active",
      progress: 0,
    });
    res.status(201).json({ goal });
  }),
);

goalsRouter.post(
  "/:id/decompose/intake",
  ah(async (req, res) => {
    const parsed = BaselineDecomposeSchema.parse(req.body ?? {});
    const result = await generateGoalDecomposeQuestions(
      req.user!.id,
      String(req.params.id),
      parsed,
    );
    res.json(result);
  }),
);

goalsRouter.post(
  "/:id/decompose",
  ah(async (req, res) => {
    const parsed = DecomposeGoalSchema.parse(req.body ?? {});
    const result = await decomposeGoal(
      req.user!.id,
      String(req.params.id),
      parsed,
    );
    res.status(201).json(result);
  }),
);

goalsRouter.put(
  "/:id",
  ah(async (req, res) => {
    const parsed = UpdateGoalSchema.parse(req.body ?? {});
    const goal = await updateGoal(
      req.user!.id,
      String(req.params.id),
      parsed,
    );
    res.json({ goal });
  }),
);

goalsRouter.delete(
  "/:id",
  ah(async (req, res) => {
    try {
      await deleteGoal(req.user!.id, String(req.params.id));
      res.status(204).end();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Delete failed";
      if (message === "Goal not found") {
        res.status(404).json({ error: message });
        return;
      }
      if (message === "Inbox goal cannot be deleted") {
        res.status(400).json({ error: message });
        return;
      }
      throw err;
    }
  }),
);

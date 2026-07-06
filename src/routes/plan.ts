import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { planLimiter } from "../middleware/rateLimit";
import { ah } from "../lib/asyncHandler";
import { generatePlan } from "../services/ai/planner";
import type { Enums } from "../types/database.types";

export const planRouter = Router();
planRouter.use(requireAuth);

planRouter.post(
  "/",
  planLimiter,
  ah(async (req, res) => {
    const trigger: Enums<"planning_trigger"> =
      req.body?.trigger ?? "manual";
    const date =
      typeof req.body?.date === "string" ? req.body.date : undefined;
    const focusGoalId =
      typeof req.body?.focus_goal_id === "string"
        ? req.body.focus_goal_id
        : undefined;
    const result = await generatePlan(
      req.user!.id,
      trigger,
      date,
      focusGoalId,
    );
    res.json(result);
  }),
);

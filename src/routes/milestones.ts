import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import { updateMilestoneStatus } from "../services/db/milestones";

export const milestonesRouter = Router();
milestonesRouter.use(requireAuth);

milestonesRouter.put(
  "/:id",
  ah(async (req, res) => {
    const milestone = await updateMilestoneStatus(
      req.user!.id,
      String(req.params.id),
      req.body?.status,
    );
    res.json({ milestone });
  }),
);

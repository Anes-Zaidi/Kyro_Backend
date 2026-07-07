import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  getOrCreateTourDemoUnload,
  seedTourWorkspace,
} from "../services/tours/tour-demo";

export const toursRouter = Router();
toursRouter.use(requireAuth);

toursRouter.post(
  "/demo-unload",
  ah(async (req, res) => {
    const result = await getOrCreateTourDemoUnload(req.user!.id);
    res.status(201).json(result);
  }),
);

toursRouter.post(
  "/seed-workspace",
  ah(async (req, res) => {
    const result = await seedTourWorkspace(req.user!.id);
    res.status(201).json(result);
  }),
);

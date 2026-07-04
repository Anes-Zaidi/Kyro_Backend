import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  deactivatePreference,
  getActivePreferences,
} from "../services/db/preferences";

export const preferencesRouter = Router();
preferencesRouter.use(requireAuth);

preferencesRouter.get(
  "/",
  ah(async (req, res) => {
    const preferences = await getActivePreferences(req.user!.id);
    res.json({ preferences });
  }),
);

preferencesRouter.delete(
  "/:id",
  ah(async (req, res) => {
    const preference = await deactivatePreference(
      req.user!.id,
      String(req.params.id),
    );
    res.json({ preference });
  }),
);

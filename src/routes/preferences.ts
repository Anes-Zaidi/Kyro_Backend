import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import { getLifeAreas, getProfile } from "../services/db/profile";
import {
  deactivatePreference,
  getActivePreferences,
  syncProfileLearnedPreferences,
} from "../services/db/preferences";

export const preferencesRouter = Router();
preferencesRouter.use(requireAuth);

preferencesRouter.get(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const profile = await getProfile(userId);
    const lifeAreas = await getLifeAreas(userId);
    if (profile) {
      await syncProfileLearnedPreferences(userId, profile, lifeAreas).catch(
        (err) =>
          console.error("[preferences] sync learned preferences failed:", err),
      );
    }
    const preferences = await getActivePreferences(userId);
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

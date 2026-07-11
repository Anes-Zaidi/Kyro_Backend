import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  deleteLifeArea,
  getLifeAreas,
  getProfile,
  upsertLifeArea,
  upsertProfile,
} from "../services/db/profile";
import {
  deactivatePreferenceBySourceId,
  syncProfileLearnedPreferences,
} from "../services/db/preferences";
import { seedNotificationPreferences } from "../services/db/notifications";
import {
  planningPrefsChanged,
  runPlanningForUser,
} from "../services/ai/run-planning";

export const profileRouter = Router();
profileRouter.use(requireAuth);

const UpdateProfileSchema = z
  .object({
    first_name: z.string().trim().min(1, "First name is required").optional(),
    last_name: z.string().trim().nullish(),
    timezone: z.string().trim().nullish(),
    locale: z.string().trim().nullish(),
    planning_style: z.enum(["structured", "balanced", "flexible"]).nullish(),
    wake_up_time: z.string().nullish(),
    sleep_time: z.string().nullish(),
    preferred_work_start: z.string().nullish(),
    preferred_work_end: z.string().nullish(),
    planning_mode: z.enum(["daily", "weekly", "biweekly"]).optional(),
    weekly_plan_day: z.number().int().min(0).max(6).nullish(),
  })
  .strict();

const LifeAreaSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Life area name is required"),
  color: z.string().trim().nullish(),
  icon: z.string().trim().nullish(),
});

profileRouter.get(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const profile = await getProfile(userId);
    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    const lifeAreas = await getLifeAreas(userId);
    await syncProfileLearnedPreferences(userId, profile, lifeAreas).catch(
      (err) => console.error("[profile] sync learned preferences failed:", err),
    );
    res.json({ profile, life_areas: lifeAreas });
  }),
);

profileRouter.put(
  "/",
  ah(async (req, res) => {
    const parsed = UpdateProfileSchema.parse(req.body ?? {});
    const userId = req.user!.id;
    const before = await getProfile(userId);
    const profile = await upsertProfile(userId, parsed);

    seedNotificationPreferences(userId).catch((err) =>
      console.error("[profile] seed notification prefs failed:", err),
    );

    const shouldPlan =
      req.body?.run_planning === true ||
      (before && planningPrefsChanged(before, profile));

    if (shouldPlan) {
      void runPlanningForUser(userId, {
        immediate: true,
        trigger: "preference_change",
      }).catch((err) =>
        console.error("[profile] instant planning failed:", err),
      );
    }

    const lifeAreas = await getLifeAreas(userId);
    await syncProfileLearnedPreferences(userId, profile, lifeAreas).catch(
      (err) => console.error("[profile] sync learned preferences failed:", err),
    );

    res.json({ profile, planningStarted: shouldPlan });
  }),
);

profileRouter.post(
  "/life-areas",
  ah(async (req, res) => {
    const parsed = LifeAreaSchema.parse(req.body ?? {});
    const userId = req.user!.id;
    const lifeArea = await upsertLifeArea(userId, parsed);
    const profile = await getProfile(userId);
    const lifeAreas = await getLifeAreas(userId);
    if (profile) {
      await syncProfileLearnedPreferences(userId, profile, lifeAreas).catch(
        (err) => console.error("[profile] sync learned preferences failed:", err),
      );
    }
    res.status(201).json({ life_area: lifeArea });
  }),
);

profileRouter.delete(
  "/life-areas/:id",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const id = String(req.params.id);
    await deleteLifeArea(userId, id);
    await deactivatePreferenceBySourceId(userId, `profile:life_area:${id}`).catch(
      () => undefined,
    );
    const profile = await getProfile(userId);
    const lifeAreas = await getLifeAreas(userId);
    if (profile) {
      await syncProfileLearnedPreferences(userId, profile, lifeAreas).catch(
        (err) => console.error("[profile] sync learned preferences failed:", err),
      );
    }
    res.status(204).end();
  }),
);

import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import { normalizeApiError } from "../lib/errors";
import { getProfile } from "../services/db/profile";
import {
  patchScheduleItem,
  updateScheduleItemStatus,
} from "../services/db/schedule";
import {
  deleteExportedItem,
  pushScheduleToGoogle,
} from "../services/integrations/google-calendar";

export const scheduleRouter = Router();
scheduleRouter.use(requireAuth);

const PatchScheduleSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    start_at: z.string().min(1).optional(),
    end_at: z.string().min(1).optional(),
  })
  .refine(
    (body) => body.title || body.start_at || body.end_at,
    { message: "At least one field is required" },
  );

scheduleRouter.patch(
  "/:id",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const body = PatchScheduleSchema.parse(req.body ?? {});

    try {
      const item = await patchScheduleItem(userId, id, body);
      const profile = await getProfile(userId);
      const google_sync = await pushScheduleToGoogle(
        userId,
        item,
        profile?.timezone,
      );
      res.json({ schedule_item: item, google_sync });
    } catch (err) {
      const { status, error } = normalizeApiError(err);
      res.status(status).json({ error });
    }
  }),
);

scheduleRouter.put(
  "/:id",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const status = req.body?.status;

    const item = await updateScheduleItemStatus(userId, id, status);

    if (status === "cancelled") {
      void deleteExportedItem(userId, id).catch((err) =>
        console.error("[schedule] gcal delete failed:", err),
      );
    }

    res.json({ schedule_item: item });
  }),
);

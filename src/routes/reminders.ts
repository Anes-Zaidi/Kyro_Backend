import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createReminder,
  getPendingReminders,
  updateReminderStatus,
} from "../services/db/reminders";

export const remindersRouter = Router();
remindersRouter.use(requireAuth);

remindersRouter.get(
  "/",
  ah(async (req, res) => {
    const reminders = await getPendingReminders(req.user!.id);
    res.json({ reminders });
  }),
);

remindersRouter.post(
  "/",
  ah(async (req, res) => {
    const reminder = await createReminder(req.user!.id, req.body ?? {});
    res.status(201).json({ reminder });
  }),
);

remindersRouter.put(
  "/:id",
  ah(async (req, res) => {
    const reminder = await updateReminderStatus(
      req.user!.id,
      String(req.params.id),
      req.body?.status,
    );
    res.json({ reminder });
  }),
);

import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createCalendarEvent,
  getWeekEvents,
  updateCalendarEvent,
} from "../services/db/calendar";
import { getProfile } from "../services/db/profile";
import { getWeekSchedule } from "../services/db/schedule";
import {
  hasHealthyConnection,
  importEvents,
  pushCalendarEventToGoogle,
} from "../services/integrations/google-calendar";

export const calendarRouter = Router();
calendarRouter.use(requireAuth);

calendarRouter.get(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const week =
      typeof req.query.week === "string" ? req.query.week : undefined;

    if (await hasHealthyConnection(userId)) {
      await importEvents(userId, week);
    }

    const [events, schedule] = await Promise.all([
      getWeekEvents(userId, week),
      getWeekSchedule(userId, week),
    ]);
    res.json({ events, schedule });
  }),
);

calendarRouter.post(
  "/",
  ah(async (req, res) => {
    const event = await createCalendarEvent(req.user!.id, req.body ?? {});
    res.status(201).json({ event });
  }),
);

calendarRouter.patch(
  "/:id",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const event = await updateCalendarEvent(userId, id, req.body ?? {});
    const profile = await getProfile(userId);
    const google_sync = await pushCalendarEventToGoogle(
      userId,
      event,
      profile?.timezone,
    );
    res.json({ event, google_sync });
  }),
);

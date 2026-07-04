import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createBrainDump,
  getTodayBrainDumps,
} from "../services/db/brain_dumps";
import { getProfile } from "../services/db/profile";
import { localDateKey } from "../lib/dates";
import { classifyAndPersist } from "../services/ai/classifier";

export const brainDumpsRouter = Router();
brainDumpsRouter.use(requireAuth);

brainDumpsRouter.get(
  "/",
  ah(async (req, res) => {
    const profile = await getProfile(req.user!.id);
    const tz = profile?.timezone ?? null;
    const date =
      typeof req.query.date === "string"
        ? req.query.date
        : localDateKey(tz);
    const dumps = await getTodayBrainDumps(req.user!.id, date, tz);
    res.json({ brain_dumps: dumps });
  }),
);

brainDumpsRouter.post(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const raw = String(req.body?.raw_content ?? "").trim();
    if (!raw) {
      res.status(400).json({ error: "raw_content is required" });
      return;
    }

    const dump = await createBrainDump(userId, raw);

    // Fire-and-forget classification; the client polls for the result.
    classifyAndPersist(userId, dump.id).catch((err) => {
      console.error("Brain dump classification failed:", err);
    });

    res.status(201).json({ brain_dump: dump });
  }),
);

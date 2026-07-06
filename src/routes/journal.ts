import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { journalLimiter } from "../middleware/rateLimit";
import { ah } from "../lib/asyncHandler";
import {
  getRecentEntries,
  getTodayEntry,
  upsertEntry,
} from "../services/db/journal";
import { generateReflectionPrompt } from "../services/ai/reflection";
import { getAgentOutput } from "../services/db/agent_outputs";
import { getProfile } from "../services/db/profile";
import { localDateKey } from "../lib/dates";

export const journalRouter = Router();
journalRouter.use(requireAuth);
journalRouter.use(journalLimiter);

journalRouter.get(
  "/today",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const profile = await getProfile(userId);
    const dateKey = localDateKey(profile?.timezone);
    const tz = profile?.timezone ?? null;
    const entry = await getTodayEntry(userId, dateKey, tz);

    const cached = await getAgentOutput(userId, dateKey, "evening");
    const cachedPrompt = (cached?.payload as { reflectionPrompt?: string } | null)
      ?.reflectionPrompt;

    const reflectionPrompt =
      cachedPrompt ?? (await generateReflectionPrompt(userId, dateKey, tz));

    res.json({ entry, reflectionPrompt });
  }),
);

journalRouter.get(
  "/",
  ah(async (req, res) => {
    const entries = await getRecentEntries(req.user!.id);
    res.json({ entries });
  }),
);

journalRouter.patch(
  "/today",
  ah(async (req, res) => {
    const content = String(req.body?.content ?? "");
    const mood =
      typeof req.body?.mood === "string" ? req.body.mood : undefined;
    const entry = await upsertEntry(req.user!.id, content, mood);
    res.json({ entry });
  }),
);

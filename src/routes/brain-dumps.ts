import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { aiAuthenticatedLimiter } from "../middleware/rateLimit";
import { ah } from "../lib/asyncHandler";
import {
  createBrainDump,
  getBrainDump,
  getTodayBrainDumpsWithItems,
} from "../services/db/brain_dumps";
import { getBrainDumpItem } from "../services/db/brain_dump_items";
import { getProfile } from "../services/db/profile";
import { localDateKey } from "../lib/dates";
import {
  classifyAndPersist,
  retryClassification,
} from "../services/ai/classifier";
import {
  applyBrainDumpItemConfirm,
  dismissBrainDumpItem,
  patchBrainDumpItem,
} from "../services/ai/brain-dump-router";

export const brainDumpsRouter = Router();
brainDumpsRouter.use(requireAuth);
brainDumpsRouter.use((req, res, next) => {
  if (req.method === "GET") {
    next();
    return;
  }
  aiAuthenticatedLimiter(req, res, next);
});

brainDumpsRouter.get(
  "/",
  ah(async (req, res) => {
    const profile = await getProfile(req.user!.id);
    const tz = profile?.timezone ?? null;
    const date =
      typeof req.query.date === "string"
        ? req.query.date
        : localDateKey(tz);
    const dumps = await getTodayBrainDumpsWithItems(req.user!.id, date, tz);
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

    classifyAndPersist(userId, dump.id).catch((err) => {
      console.error("Brain dump classification failed:", err);
    });

    res.status(201).json({ brain_dump: dump });
  }),
);

brainDumpsRouter.post(
  "/:id/retry",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const dump = await getBrainDump(userId, String(req.params.id));
    if (!dump) {
      res.status(404).json({ error: "Brain dump not found" });
      return;
    }

    retryClassification(userId, dump.id).catch((err) => {
      console.error("Brain dump retry classification failed:", err);
    });

    res.json({ brain_dump: { ...dump, classification_status: "pending" } });
  }),
);

const ConfirmSchema = z.object({
  goal_id: z.string().uuid().nullable().optional(),
});

const PatchItemSchema = z.object({
  content: z.string().min(1).optional(),
  suggested_title: z.string().optional(),
  classification: z
    .enum([
      "goal",
      "task",
      "reminder",
      "journal_entry",
      "memory",
      "idea",
      "none",
    ])
    .optional(),
  suggested_goal_id: z.string().uuid().nullable().optional(),
  suggest_reminder_at: z.string().nullable().optional(),
});

brainDumpsRouter.post(
  "/items/:itemId/confirm",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const parsed = ConfirmSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const item = await getBrainDumpItem(userId, String(req.params.itemId));
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }

    if (item.id.startsWith("legacy-")) {
      res.status(400).json({ error: "Legacy items cannot be confirmed" });
      return;
    }

    try {
      const updated = await applyBrainDumpItemConfirm(userId, item, {
        goal_id: parsed.data.goal_id,
      });
      res.json({ item: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Confirm failed";
      res.status(400).json({ error: message });
    }
  }),
);

brainDumpsRouter.post(
  "/items/:itemId/dismiss",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const item = await getBrainDumpItem(userId, String(req.params.itemId));
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }

    if (item.id.startsWith("legacy-")) {
      res.status(400).json({ error: "Legacy items cannot be dismissed" });
      return;
    }

    const updated = await dismissBrainDumpItem(userId, item.id);
    res.json({ item: updated });
  }),
);

brainDumpsRouter.patch(
  "/items/:itemId",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const parsed = PatchItemSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const item = await getBrainDumpItem(userId, String(req.params.itemId));
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }

    if (item.id.startsWith("legacy-")) {
      res.status(400).json({ error: "Legacy items cannot be edited" });
      return;
    }

    if (item.action_status !== "pending") {
      res.status(400).json({ error: "Only pending items can be edited" });
      return;
    }

    const updated = await patchBrainDumpItem(userId, item.id, parsed.data);
    res.json({ item: updated });
  }),
);

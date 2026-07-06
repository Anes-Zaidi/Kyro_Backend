import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  archiveIdea,
  createIdea,
  getIdea,
  getIdeas,
  updateIdea,
} from "../services/db/ideas";

export const ideasRouter = Router();
ideasRouter.use(requireAuth);

const CreateIdeaSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().nullish(),
  life_area_id: z.string().uuid().nullish(),
});

const UpdateIdeaSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    description: z.string().trim().nullish(),
    status: z.enum(["saved", "exploring", "archived", "promoted"]).optional(),
    life_area_id: z.string().uuid().nullish(),
  })
  .partial();

ideasRouter.get(
  "/",
  ah(async (req, res) => {
    const statusParam = req.query.status;
    const status =
      statusParam === "active"
        ? ("active" as const)
        : statusParam === "saved" ||
            statusParam === "exploring" ||
            statusParam === "archived" ||
            statusParam === "promoted"
          ? statusParam
          : undefined;

    const ideas = await getIdeas(req.user!.id, { status });
    res.json({ ideas });
  }),
);

ideasRouter.post(
  "/",
  ah(async (req, res) => {
    const parsed = CreateIdeaSchema.parse(req.body ?? {});
    const idea = await createIdea(req.user!.id, {
      title: parsed.title,
      description: parsed.description ?? null,
      life_area_id: parsed.life_area_id ?? null,
      source: "manual",
      status: "saved",
    });
    res.status(201).json({ idea });
  }),
);

ideasRouter.patch(
  "/:id",
  ah(async (req, res) => {
    const existing = await getIdea(req.user!.id, String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Idea not found" });
      return;
    }

    const parsed = UpdateIdeaSchema.parse(req.body ?? {});
    const idea = await updateIdea(req.user!.id, existing.id, parsed);
    res.json({ idea });
  }),
);

ideasRouter.delete(
  "/:id",
  ah(async (req, res) => {
    const existing = await getIdea(req.user!.id, String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Idea not found" });
      return;
    }

    const idea = await archiveIdea(req.user!.id, existing.id);
    res.json({ idea });
  }),
);

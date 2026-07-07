import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createIdeaColumn,
  deleteIdeaColumn,
  ensureIdeaColumns,
  updateIdeaColumn,
} from "../services/db/idea-columns";
import {
  archiveIdea,
  createIdea,
  getIdea,
  getIdeas,
  getIdeasBoard,
  promoteIdea,
  updateIdea,
} from "../services/db/ideas";

export const ideasRouter = Router();
ideasRouter.use(requireAuth);

const CreateIdeaSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().nullish(),
  life_area_id: z.string().uuid().nullish(),
  column_id: z.string().uuid().optional(),
});

const UpdateIdeaSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    description: z.string().trim().nullish(),
    status: z.enum(["saved", "exploring", "archived", "promoted"]).optional(),
    life_area_id: z.string().uuid().nullish(),
    column_id: z.string().uuid().nullable().optional(),
  })
  .partial();

const ColumnSchema = z.object({
  name: z.string().trim().min(1, "Column name is required").max(80),
});

ideasRouter.get(
  "/board",
  ah(async (req, res) => {
    const board = await getIdeasBoard(req.user!.id);
    res.json(board);
  }),
);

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
  "/columns",
  ah(async (req, res) => {
    const parsed = ColumnSchema.parse(req.body ?? {});
    const column = await createIdeaColumn(req.user!.id, parsed.name);
    res.status(201).json({ column });
  }),
);

ideasRouter.patch(
  "/columns/:id",
  ah(async (req, res) => {
    const parsed = ColumnSchema.partial().parse(req.body ?? {});
    const column = await updateIdeaColumn(req.user!.id, String(req.params.id), {
      name: parsed.name,
    });
    res.json({ column });
  }),
);

ideasRouter.delete(
  "/columns/:id",
  ah(async (req, res) => {
    await deleteIdeaColumn(req.user!.id, String(req.params.id));
    res.status(204).end();
  }),
);

ideasRouter.post(
  "/",
  ah(async (req, res) => {
    const parsed = CreateIdeaSchema.parse(req.body ?? {});
    const columns = await ensureIdeaColumns(req.user!.id);
    const columnId = parsed.column_id ?? columns[0]?.id ?? null;
    const idea = await createIdea(req.user!.id, {
      title: parsed.title,
      description: parsed.description ?? null,
      life_area_id: parsed.life_area_id ?? null,
      column_id: columnId,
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

const PromoteIdeaSchema = z.object({
  target: z.enum(["goal", "task"]),
  goal_id: z.string().uuid().nullable().optional(),
});

ideasRouter.post(
  "/:id/promote",
  ah(async (req, res) => {
    const existing = await getIdea(req.user!.id, String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Idea not found" });
      return;
    }

    const parsed = PromoteIdeaSchema.parse(req.body ?? {});
    const idea = await promoteIdea(req.user!.id, existing.id, parsed);
    res.json({ idea });
  }),
);

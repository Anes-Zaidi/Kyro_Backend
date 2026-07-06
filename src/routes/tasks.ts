import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import { getGoalTasks, createTask, updateTask } from "../services/db/tasks";
import { ensureInboxMilestone } from "../services/db/milestones";
import {
  createReminder,
  getAllReminders,
  updateReminder,
} from "../services/db/reminders";

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const CreateReminderSchema = z.object({
  content: z.string().min(1),
  remind_at: z.string().datetime().nullish(),
  linked_goal_id: z.string().uuid().nullish(),
});

const UpdateReminderSchema = z.object({
  content: z.string().min(1).optional(),
  status: z.enum(["pending", "completed", "snoozed", "dismissed"]).optional(),
  remind_at: z.string().datetime().nullish(),
  linked_goal_id: z.string().uuid().nullish(),
});

const UpdateTaskSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    description: z.string().nullable().optional(),
    deadline: z.string().datetime().nullable().optional(),
    importance: z.number().int().min(1).max(5).optional(),
    estimated_minutes: z.number().int().min(0).nullable().optional(),
    energy_level: z.enum(["low", "medium", "high"]).nullable().optional(),
    status: z
      .enum([
        "pending",
        "scheduled",
        "in_progress",
        "completed",
        "cancelled",
      ])
      .optional(),
    milestone_id: z.string().uuid().optional(),
    goal_id: z.string().uuid().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

const TaskStatusQuerySchema = z.enum(["open", "completed", "all"]).default("open");

const CreateGoalTaskSchema = z.object({
  goal_id: z.string().uuid(),
  title: z.string().trim().min(1, "Task title is required"),
  deadline: z.string().datetime().nullish(),
  milestone_id: z.string().uuid().optional(),
});

// Unified view: goal-linked tasks + goal-independent reminders.
tasksRouter.get(
  "/inbox",
  ah(async (req, res) => {
    const inbox = await ensureInboxMilestone(req.user!.id);
    res.json({
      inbox: {
        goal_id: inbox.goal.id,
        milestone_id: inbox.milestone.id,
      },
    });
  }),
);

tasksRouter.get(
  "/",
  ah(async (req, res) => {
    const userId = req.user!.id;
    const status = TaskStatusQuerySchema.parse(req.query.status ?? "open");
    const [goalTasks, reminders, inbox] = await Promise.all([
      getGoalTasks(userId, status),
      getAllReminders(userId),
      ensureInboxMilestone(userId),
    ]);
    res.json({
      goalTasks,
      reminders,
      inbox: {
        goal_id: inbox.goal.id,
        milestone_id: inbox.milestone.id,
      },
    });
  }),
);

tasksRouter.post(
  "/",
  ah(async (req, res) => {
    const parsed = CreateGoalTaskSchema.parse(req.body ?? {});
    const task = await createTask(req.user!.id, {
      goal_id: parsed.goal_id,
      milestone_id: parsed.milestone_id,
      title: parsed.title,
      deadline: parsed.deadline ?? null,
    });
    res.status(201).json({ task });
  }),
);

tasksRouter.post(
  "/reminders",
  ah(async (req, res) => {
    const parsed = CreateReminderSchema.parse(req.body ?? {});
    const reminder = await createReminder(req.user!.id, {
      content: parsed.content,
      remind_at: parsed.remind_at ?? null,
      linked_goal_id: parsed.linked_goal_id ?? null,
      integration_source: "manual",
      status: "pending",
    });
    res.status(201).json({ reminder });
  }),
);

tasksRouter.put(
  "/reminders/:id",
  ah(async (req, res) => {
    const parsed = UpdateReminderSchema.parse(req.body ?? {});
    const reminder = await updateReminder(
      req.user!.id,
      String(req.params.id),
      parsed,
    );
    res.json({ reminder });
  }),
);

tasksRouter.put(
  "/:id",
  ah(async (req, res) => {
    const parsed = UpdateTaskSchema.parse(req.body ?? {});
    const task = await updateTask(req.user!.id, String(req.params.id), parsed);
    res.json({ task });
  }),
);

import { createIdea } from "../db/ideas";
import { getGoals, createGoal } from "../db/goals";
import { createTask } from "../db/tasks";
import { createReminder } from "../db/reminders";
import { upsertPreference } from "../db/preferences";
import { getProfile, upsertProfile } from "../db/profile";
import { getTodayEntry, upsertEntry } from "../db/journal";
import type { Enums, TablesUpdate } from "../../types/database.types";
import {
  setItemActionStatus,
  updateBrainDumpItem,
  type BrainDumpItemRow,
} from "../db/brain_dump_items";

type GoalSummary = { id: string; title: string };

export function matchGoalByTitle(
  goals: GoalSummary[],
  title: string,
): string | null {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return null;

  const exact = goals.find((g) => g.title.toLowerCase() === normalized);
  if (exact) return exact.id;

  const partial = goals.find(
    (g) =>
      g.title.toLowerCase().includes(normalized) ||
      normalized.includes(g.title.toLowerCase()),
  );
  return partial?.id ?? null;
}

export async function resolveGoalId(
  userId: string,
  suggestedGoalId: string | null,
  suggestedGoalTitle: string,
  goals?: GoalSummary[],
): Promise<string | null> {
  const list = goals ?? (await getGoals(userId)).map((g) => ({
    id: g.id,
    title: g.title,
  }));

  if (suggestedGoalId) {
    const exists = list.some((g) => g.id === suggestedGoalId);
    if (exists) return suggestedGoalId;
  }

  return matchGoalByTitle(list, suggestedGoalTitle);
}

export async function getOrCreateInboxGoal(userId: string) {
  const profile = await getProfile(userId);
  if (profile?.inbox_goal_id) {
    const goals = await getGoals(userId);
    const existing = goals.find((g) => g.id === profile.inbox_goal_id);
    if (existing) return existing;
  }

  const goal = await createGoal(userId, {
    title: "Inbox",
    description: "Quick tasks captured from brain dump",
    status: "active",
    priority: 1,
    progress: 0,
  });

  await upsertProfile(userId, { inbox_goal_id: goal.id });
  return goal;
}

export async function applyBrainDumpItemAuto(
  userId: string,
  item: BrainDumpItemRow,
  brainDumpId: string,
) {
  switch (item.classification) {
    case "reminder": {
      const remindAt =
        item.suggest_reminder_at && item.suggest_reminder_at.length > 0
          ? item.suggest_reminder_at
          : null;

      const reminder = await createReminder(userId, {
        content: item.suggested_title || item.content,
        remind_at: remindAt,
        created_from: "reminder",
        source_brain_dump_id: brainDumpId,
        status: "pending",
      });

      return setItemActionStatus(userId, item.id, "auto_applied", {
        linked_entity_id: reminder.id,
        linked_entity_type: "reminder",
      });
    }
    case "memory": {
      await upsertPreference(userId, {
        category: "other",
        insight: item.content,
        source: "brain_dump",
        source_event_id: item.id,
      });

      return setItemActionStatus(userId, item.id, "auto_applied");
    }
    case "none":
      return setItemActionStatus(userId, item.id, "dismissed");
    default:
      return item;
  }
}

export async function applyBrainDumpItemConfirm(
  userId: string,
  item: BrainDumpItemRow,
  opts?: { goal_id?: string | null },
) {
  if (item.action_status !== "pending") {
    throw new Error("Item is not pending confirmation");
  }

  const title = item.suggested_title?.trim() || item.content.trim();

  switch (item.classification) {
    case "goal": {
      const goal = await createGoal(userId, {
        title,
        status: "active",
        priority: 3,
        progress: 0,
      });
      return setItemActionStatus(userId, item.id, "confirmed", {
        linked_entity_id: goal.id,
        linked_entity_type: "goal",
      });
    }
    case "task": {
      let resolvedGoalId: string;
      if (opts && opts.goal_id !== undefined) {
        resolvedGoalId =
          opts.goal_id ?? (await getOrCreateInboxGoal(userId)).id;
      } else if (item.suggested_goal_id) {
        resolvedGoalId = item.suggested_goal_id;
      } else {
        resolvedGoalId = (await getOrCreateInboxGoal(userId)).id;
      }

      const task = await createTask(userId, {
        goal_id: resolvedGoalId,
        title,
        deadline: item.suggest_reminder_at ?? null,
      });

      return setItemActionStatus(userId, item.id, "confirmed", {
        linked_entity_id: task.id,
        linked_entity_type: "task",
      });
    }
    case "journal_entry": {
      const profile = await getProfile(userId);
      const existing = await getTodayEntry(
        userId,
        undefined,
        profile?.timezone ?? null,
      );
      const paragraph = item.content.trim();
      const content = existing?.content
        ? `${existing.content.trim()}\n\n${paragraph}`
        : paragraph;

      const entry = await upsertEntry(userId, content, existing?.mood ?? null);

      return setItemActionStatus(userId, item.id, "confirmed", {
        linked_entity_id: entry.id,
        linked_entity_type: "journal_entry",
      });
    }
    case "idea": {
      const idea = await createIdea(userId, {
        title,
        description: item.content.trim(),
        source: "brain_dump",
        source_brain_dump_item_id: item.id,
        status: "saved",
      });

      return setItemActionStatus(userId, item.id, "confirmed", {
        linked_entity_id: idea.id,
        linked_entity_type: "idea",
      });
    }
    default:
      throw new Error(`Cannot confirm classification: ${item.classification}`);
  }
}

export async function dismissBrainDumpItem(userId: string, itemId: string) {
  return setItemActionStatus(userId, itemId, "dismissed");
}

export async function patchBrainDumpItem(
  userId: string,
  itemId: string,
  patch: {
    content?: string;
    suggested_title?: string;
    classification?: Enums<"brain_dump_classification">;
    suggested_goal_id?: string | null;
    suggest_reminder_at?: string | null;
  },
) {
  const row: TablesUpdate<"brain_dump_items"> = {};
  if (patch.content !== undefined) row.content = patch.content;
  if (patch.suggested_title !== undefined) {
    row.suggested_title = patch.suggested_title || null;
  }
  if (patch.classification !== undefined) {
    row.classification = patch.classification;
  }
  if (patch.suggested_goal_id !== undefined) {
    row.suggested_goal_id = patch.suggested_goal_id;
  }
  if (patch.suggest_reminder_at !== undefined) {
    row.suggest_reminder_at = patch.suggest_reminder_at;
  }
  return updateBrainDumpItem(userId, itemId, row);
}

export type ParsedClassifierItem = {
  content: string;
  classification: Enums<"brain_dump_classification">;
  reasoning: string;
  suggested_title: string;
  suggest_reminder_at: string;
  suggested_goal_title: string;
};

export async function resolveSuggestedGoalIds(
  userId: string,
  items: ParsedClassifierItem[],
) {
  const goals = (await getGoals(userId)).map((g) => ({
    id: g.id,
    title: g.title,
  }));

  return Promise.all(
    items.map(async (item) => {
      if (item.classification !== "task") {
        return { ...item, suggested_goal_id: null as string | null };
      }
      const suggestedGoalId = await resolveGoalId(
        userId,
        null,
        item.suggested_goal_title,
        goals,
      );
      return { ...item, suggested_goal_id: suggestedGoalId };
    }),
  );
}

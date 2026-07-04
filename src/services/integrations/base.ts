import type { Tables } from "../../types/database.types";

export type Reminder = Tables<"reminders">;

/** A task as returned by an external provider (Notion, Todoist, Trello, …). */
export interface ExternalTask {
  externalId: string;
  title: string;
  description?: string;
  deadline?: string; // ISO 8601
  completed: boolean;
}

export interface SyncResult {
  imported: number;
  updated: number;
  deleted: number;
}

/** The contract every third-party task provider must satisfy. */
export interface IntegrationProvider {
  provider: "notion" | "todoist" | "trello";
  /** Validate the oauth_connections.metadata shape for this provider. */
  validateMetadata(raw: unknown): asserts raw is Record<string, unknown>;
  fetchTasks(userId: string): Promise<ExternalTask[]>;
  pushReminder(userId: string, reminder: Reminder): Promise<string>;
  syncAll(userId: string): Promise<SyncResult>;
}

/**
 * Provider registry. Add one line per provider once its service file exists.
 * Until then, getProvider throws a NotImplemented error the route surfaces as
 * HTTP 501 — so the frontend can ship "coming soon" cards against a live route.
 */
const providers: Partial<Record<string, IntegrationProvider>> = {
  // todoist: new TodoistProvider(),
  // notion:  new NotionProvider(),
  // trello:  new TrelloProvider(),
};

export class ProviderNotImplementedError extends Error {
  constructor(name: string) {
    super(`Integration provider "${name}" is not yet implemented`);
    this.name = "ProviderNotImplementedError";
  }
}

export function getProvider(name: string): IntegrationProvider {
  const p = providers[name];
  if (!p) throw new ProviderNotImplementedError(name);
  return p;
}

export function isProviderRegistered(name: string): boolean {
  return Boolean(providers[name]);
}

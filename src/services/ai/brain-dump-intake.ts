import { createBrainDump, getBrainDump } from "../db/brain_dumps";
import { getItemsForDumps } from "../db/brain_dump_items";
import { classifyAndPersist } from "./classifier";

/** How long the Home chat waits for classification before returning "still sorting". */
const CLASSIFY_TIMEOUT_MS = 20_000;

export type UnloadResult = {
  brainDumpId: string;
  /** Pending item ids needing confirm; empty while still classifying. */
  pendingItemIds: string[];
  status: "completed" | "pending" | "failed";
};

/**
 * Shared "create + classify" used by both the brain-dumps route and the Home
 * chat unload path. Awaits classification up to a timeout so the caller can
 * return item cards immediately; if it doesn't finish in time, classification
 * continues in the background and the client polls for updates.
 *
 * Classification charges the same `brain_dump_classify` credit as the standalone
 * Unload endpoint (via `callLlmJson` inside `classifyAndPersist`).
 */
export async function createAndClassifyBrainDump(
  userId: string,
  rawContent: string,
): Promise<UnloadResult> {
  const dump = await createBrainDump(userId, rawContent);

  const classifyPromise = classifyAndPersist(userId, dump.id).catch((err) => {
    console.error("[brain-dump-intake] classification failed:", err);
    return null;
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), CLASSIFY_TIMEOUT_MS);
  });

  const outcome = await Promise.race([
    classifyPromise.then(() => "done" as const),
    timeout,
  ]);
  if (timer) clearTimeout(timer);

  if (outcome === "timeout") {
    return { brainDumpId: dump.id, pendingItemIds: [], status: "pending" };
  }

  const fresh = await getBrainDump(userId, dump.id);
  const status = (fresh?.classification_status ?? "pending") as
    | "completed"
    | "pending"
    | "failed";

  const items = await getItemsForDumps([dump.id]);
  const pendingItemIds = items
    .filter((item) => item.action_status === "pending")
    .map((item) => item.id);

  return { brainDumpId: dump.id, pendingItemIds, status };
}

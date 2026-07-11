# Unified Home chat (unload + schedule companion)

Home (`/today?tab=chat`, default) is a single chat where Kyro handles both
**brain dump capture** and **schedule companion** conversation. There is no
separate Unload tab — `TodayTabs` only has **Home** (chat) and **Journal**.

## Message parts contract

Backend: [`Backend/src/lib/chat-parts.ts`](../../src/lib/chat-parts.ts)
Frontend mirror: [`WebApp/kyro/lib/api/types.ts`](../../../WebApp/kyro/lib/api/types.ts) (`ChatPart`)

```ts
type ChatPart =
  | { type: "text"; content: string }
  | { type: "follow_up"; prompt: FollowUpPrompt }
  | { type: "brain_dump_items"; brainDumpId: string; itemIds: string[] }
  | { type: "schedule_summary"; blockCount: number; summary?: string }
  | { type: "status"; kind: "sorting" | "planning" | "done" | "error"; message: string };
```

Kyro only ever emits these whitelisted parts — never free-form HTML/Markdown.
`POST /api/today/chat` always populates `parts` (via `partsFromLegacy` on the
companion/follow-up paths); `reply` stays populated too for legacy storage and
clients that predate `parts`.

**Rendering:** `WebApp/kyro/components/app/chat-parts.tsx` maps each part to a
component. `brain_dump_items` renders `chat-brain-dump-cards.tsx`, which fetches
the dump by id, polls while `classification_status === "pending"` (same 3s /
90s watchdog as the old Unload tab), and renders `BrainDumpItemRow` for each
pending item. Confirm/dismiss/edit call the existing `brain-dumps` APIs
directly — **the model never executes writes**, only proposes UI.

## Intent routing

`Backend/src/routes/today.ts` → `POST /api/today/chat`:

```
1. followUpSelection present → existing follow-up handlers (unchanged).
2. Otherwise resolve intent (JSON includes intentResolved + intentVia):
   - intentHint "unload" / "plan" → forced (via=hint)
   - looksLikeUnload → UNLOAD (via=heuristic), including "I should…" / "need to…"
     captures; advice questions ("How should I…?") stay companion
   - isAmbiguousChatIntent → LLM chat_intent (cost 0): capture→UNLOAD, plan→plan, else companion
   - else → companion (via=heuristic)
3. UNLOAD path (Backend/src/services/ai/brain-dump-intake.ts):
   - createAndClassifyBrainDump — same as POST /api/brain-dumps
   - Never runs the planner in this request
4. Companion path: unchanged (see today-and-planning.md).
```

`looksLikeUnload` / `isAmbiguousChatIntent` — [`Backend/src/lib/unload-intent.ts`](../../src/lib/unload-intent.ts).
LLM verifier — [`Backend/src/services/ai/chat-intent.ts`](../../src/services/ai/chat-intent.ts).

## Plan-after-unload chip

After the client resolves every item in a `brain_dump_items` card (all
confirmed/dismissed) with **≥1 confirmed**, `today-chat.tsx` attaches a
client-side `plan_after_unload` follow-up chip — no extra LLM call. Selecting
it sends the normal `followUpSelection` path:

| promptId | optionId | action | Backend/src/services/follow-up/handlers.ts |
|---|---|---|---|
| `plan_after_unload` | `yes_plan` | `plan_after_unload_yes` | Runs `runPlanningForUser` (blocked by all-day preflight like any other immediate plan) |
| `plan_after_unload` | `not_yet` | `plan_after_unload_no` | No-op reply, schedule untouched |

Confirming brain-dump items **never** triggers planning by itself — only this
explicit chip (or a normal "plan my day" message) does.

## Product tour

The "today" tour (`WebApp/kyro/lib/tours/registry.ts`) now anchors on the chat
surface instead of the retired Unload tab: `data-tour="today-chat"` (composer),
`data-tour="brain-dump-items"` (cards, set in `chat-brain-dump-cards.tsx`), and
`data-tour="brain-dump-follow-up"` (per-item demo chip, set in
`brain-dump-item-row.tsx`, unchanged). The typewriter demo + seeded example dump
(`createTourDemoUnload`) runs from `today-chat.tsx` and is injected as a
synthetic user+assistant message pair rather than a separate composer.

## Redirects

Old links to the retired Unload tab redirect for one release:
`?tab=brain-dump` / `?tab=unload` / `?tab=plan` / `?tab=today` → `?tab=chat`.
Post-auth and onboarding both land on `/today?tab=chat`.

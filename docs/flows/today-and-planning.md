# Today page and planning

## Today page load

```mermaid
sequenceDiagram
  participant UI as TodayChat
  participant API as Express
  participant Redis as Upstash
  participant PG as Postgres
  participant LLM as OpenRouter

  UI->>UI: restore localStorage subtitle/messages
  UI->>API: GET /api/today/opening
  API->>Redis: getTodayOpeningCached
  alt Redis hit
    Redis-->>API: cached message
  else Redis miss
    API->>PG: daily_agent_outputs night slot
    alt Postgres hit
      PG-->>API: openingMessage
      API->>Redis: backfill TTL
    else generate once
      API->>LLM: TODAY_OPENING_PROMPT
      LLM-->>API: message
      API->>Redis: set TTL 48h
    end
  end
  API-->>UI: message
  Note over UI: skip API subtitle if localStorage has today key
```

Key files:

- Backend: [`Backend/src/services/ai/today-companion.ts`](../../Backend/src/services/ai/today-companion.ts), [`Backend/src/services/cache/ephemeral-messages.ts`](../../Backend/src/services/cache/ephemeral-messages.ts)
- Frontend: [`WebApp/kyro/components/app/today-chat.tsx`](../../WebApp/kyro/components/app/today-chat.tsx)

LocalStorage keys (date-scoped):

- `kyro-today-chat:YYYY-MM-DD` — chat messages
- `kyro-today-sub:YYYY-MM-DD` — subtitle under the greeting

## Today chat

```mermaid
sequenceDiagram
  participant UI as TodayChat
  participant API as POST /api/today/chat
  participant Companion as today-companion
  participant Intent as plan-intent
  participant Plan as run-planning

  UI->>API: messages[]
  API->>Companion: chatTodayCompanion
  Companion-->>API: reply + actions
  API->>Intent: detectImmediatePlanIntent last user message
  alt triggerPlanning or planningMode
    API->>Plan: runPlanningForUser immediate user_request
    alt success
      Plan-->>API: planning result + scheduleCount
      API->>API: replace reply with outcome message
    else failure
      Plan-->>API: planningError string
    end
  end
  API-->>UI: reply followUp planning scheduleCount
  UI->>UI: render KyroFollowUp chips under bubble
  alt user taps chip
    UI->>API: followUpSelection promptId optionId
    API->>Handler: runFollowUpAction
  end
  alt scheduleCount gt 0
    UI->>UI: onPlanUpdated refetch GET /api/today
  end
```

Chat always returns **200**. Empty plans and all-day blocks return **`followUp` chips** (not `planningError`). Hard failures set `planningError` in the handler reply only — the UI does not append a second error bubble.

Companion `reply` text may include light Markdown (**bold**, lists, small comparison tables). The web UI renders it safely via `AssistantMarkdown` (no raw HTML).

Durable lifestyle facts from chat (workout cadence, fitness goals, pacing) may be written to `learned_preferences` with `source: conversation` via `actions.learnPreferences`.

Intent routing may use a zero-cost LLM verifier when the unload heuristic is ambiguous — see [unified-chat.md](unified-chat.md). Responses include `intentResolved` / `intentVia` for analytics.

### Kyro follow-up prompts

Structured choice chips (Claude-style) under assistant messages. Types: [`Backend/src/lib/follow-up.ts`](../../Backend/src/lib/follow-up.ts), UI: [`WebApp/kyro/components/app/kyro-follow-up.tsx`](../../WebApp/kyro/components/app/kyro-follow-up.tsx).

**Response fields:** `reply`, `parts?`, `followUp?`, `planning?`, `planningError?`, `scheduleCount?`, `brainDumpId?`

**Request body:** `messages[]` plus optional `followUpSelection: { promptId, optionId }` and `intentHint?: "unload" | "plan" | "auto"`

See [unified-chat.md](unified-chat.md) for the `parts` protocol and the unload-in-chat intent router — this doc covers the companion/planning path only.

| promptId | When | Options |
|----------|------|---------|
| `all_day_blocks_planning` | All-day event on plan date | Yes convert / No keep all day |
| `empty_plan_adjust` | Planner returned zero blocks | Try again / Keep today as is |

Handlers: [`Backend/src/services/follow-up/handlers.ts`](../../Backend/src/services/follow-up/handlers.ts). Free text always works via the composer.

### All-day calendar preflight

Before calling the planner on "plan my day", [`today.ts`](../../Backend/src/routes/today.ts) refreshes Google Calendar when connected, then checks [`getDayEvents`](../../Backend/src/services/db/calendar.ts) for `is_all_day: true`. If found, returns explanation + `followUp` without LLM cost.

User confirms **Yes** → planner runs with `scheduleAllDayEventIds` → Kyro picks when/how long for each former all-day event (duration hints from titles like "30min-2h") → [`applyPlannerTimesToEvents`](../../Backend/src/services/db/calendar.ts) writes times back to `calendar_events`.

### Plan intent fallback

[`Backend/src/lib/plan-intent.ts`](../../Backend/src/lib/plan-intent.ts) sets `triggerPlanning` when the user message matches phrases like "plan my day" or "can u plan", even if the companion LLM omits the flag. Read-only questions ("what's my plan") do not trigger replanning.

The companion prompt forbids listing timed blocks in chat — only the planner writes schedule rows.

## Planning pipeline

```mermaid
sequenceDiagram
  participant Trigger as Chat or Scheduler
  participant Run as run-planning
  participant Planner as planner.generatePlan
  participant LLM as OpenRouter
  participant PG as Postgres

  Trigger->>Run: runPlanningForUser
  Run->>Planner: generatePlan userId trigger dateStr
  Planner->>LLM: PLANNER_PROMPT + context
  LLM-->>Planner: items + summary
  Planner->>Planner: sanitizePlanItems valid task_ids
  Planner->>PG: createPlanningRun before upsertScheduleItems
  Planner->>PG: upsertScheduleItems timezone-aware bounds
  Planner->>PG: applyPlannerTimesToEvents when scheduling all-day
  Planner-->>Run: summary schedule
  Run->>Run: buildOpeningFromPlan + storeOpeningMessage non-fatal
```

### When which date is planned

| Trigger | Daily | Weekly (default) | Biweekly |
|---------|-------|------------------|----------|
| **Immediate** (chat, settings, `POST /api/plan`) | **Today** | Today + next 6 days | Today + next 13 days |
| **Scheduled** (sleep − 1h) | **Tomorrow** | Next 7 days from tomorrow, only on `weekly_plan_day` | Next 14 days from tomorrow, on `weekly_plan_day`, if ≥14 days since last `scheduled_biweekly` |

Logic: [`Backend/src/services/ai/run-planning.ts`](../../Backend/src/services/ai/run-planning.ts). Horizon modes are available to all tiers.

Chat-triggered immediate plans use `planning_trigger: user_request` with `allowEmptyWithSummary: true` — empty LLM output returns summary + `followUp`, no schedule wipe.

### Schedule item sanitization

Before insert, [`Backend/src/services/ai/planner-sanitize.ts`](../../Backend/src/services/ai/planner-sanitize.ts):

- Drops items where `end_at <= start_at`
- Clears `task_id` if the LLM invented an ID not in the user's goals
- Clears `calendar_event_id` unless the ID was approved for all-day scheduling
- Keeps break blocks with null `task_id` (requires `planning_run_id` — see [data-model.md](../data-model.md))

### Timezone-aware day queries

[`Backend/src/lib/dates.ts`](../../Backend/src/lib/dates.ts) provides `dayBoundsInTimezone(dateStr, timezone)` for local-midnight windows. Schedule, tasks, journal, and brain-dump "today" queries pass the user's profile timezone via `dayBoundsForDate`.

### Opening message after plan

`storeOpeningMessage` writes to:

1. Postgres `daily_agent_outputs` (`night` slot)
2. Upstash `ephemeral:today-opening:{userId}:{localDate}`

Immediate replan clears today's Upstash key first via `clearTodayOpeningCached`.

## Scheduler-triggered planning

At `sleep_time − 1 hour` in the user's timezone ([`scheduler.ts`](../../Backend/src/services/notifications/scheduler.ts)):

- Daily: plan tomorrow
- Weekly (default for all users): plan next 7 days starting tomorrow, only on `weekly_plan_day`
- Biweekly: plan next 14 days starting tomorrow, only on `weekly_plan_day`, and only if the last `scheduled_biweekly` run was ≥ 14 local days ago

Horizon modes are available to Free and Pro (no Pro gate).

## Manual plan API

`POST /api/plan` — [`Backend/src/routes/plan.ts`](../../Backend/src/routes/plan.ts) — calls `runPlanningForUser` with `{ immediate: true }`.

## Automated tests

From `Backend/`:

```bash
npm test
```

Covers `detectImmediatePlanIntent`, `sanitizePlanItems`, `dayBoundsInTimezone`, `findFollowUpAction`, `filterAllDayEvents`, `errorMessage`, and follow-up handler partial-success recovery.

## Google Calendar sync tombstones

[`importEvents`](../../Backend/src/services/integrations/google-calendar.ts) upserts active Google events and removes local rows when:

- Google returns `status: cancelled` for an `external_id`
- A synced row (`external_id IS NOT NULL`) in the import window is missing from the API response (user deleted it in Google)

Kyro-native events (`external_id = null`) are never auto-deleted. Today chat triggers import before planning when Google Calendar is connected.

## Common pitfalls

| Symptom | Cause |
|---------|--------|
| Subtitle changes every reload | Redis miss + no localStorage; check Upstash env |
| "Plan my day" plans wrong day | Was planning tomorrow; immediate must use today |
| Chat describes plan but sidebar empty | Fixed: intent fallback + sidebar refetch when scheduleCount gt 0 |
| Empty plan shows error bubble | Fixed: summary + followUp chips, no planningError |
| All-day event blocks planning | Preflight + Yes/No chips; planner schedules timed slots |
| Stale Google event in DB | Fixed: import tombstones on sync; Today refreshes before plan |
| Chat shows duplicate planning errors | Fixed: single handler reply; sidebar refetches when scheduleCount gt 0 |
| Follow-up chips unstyled | Fixed: reuse `.chip-row` / `button.chip` in app shell |
| 400 on chat during plan | Was uncaught DB error; now returns `planningError` with real message |
| `schedule_items_check` violation | Break block without `planning_run_id`; apply migration |
| Schedule missing near midnight | Was UTC `dayBounds`; now uses profile timezone |
| `planning_runs` FK on insert | Fixed: createPlanningRun before upsertScheduleItems |

## Related docs

- [unified-chat.md](unified-chat.md)
- [journal-and-cache.md](journal-and-cache.md)
- [data-model.md](../data-model.md)

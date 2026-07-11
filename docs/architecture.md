# Architecture

## Request lifecycle

```mermaid
sequenceDiagram
  participant Browser
  participant Next as Next.js
  participant API as Express
  participant Auth as auth middleware
  participant Svc as services
  participant DB as Supabase Postgres

  Browser->>Next: page / action
  Next->>API: apiFetch with Bearer JWT
  API->>Auth: requireAuth
  Auth->>Auth: supabaseAdmin.auth.getUser
  Auth->>Svc: req.user.id
  Svc->>DB: scoped query/insert
  DB-->>Svc: rows
  Svc-->>API: result
  API-->>Browser: JSON
```

1. User signs in via Supabase Auth in the browser ([`WebApp/kyro/lib/supabase/client.ts`](../../WebApp/kyro/lib/supabase/client.ts)).
2. [`WebApp/kyro/lib/api/client.ts`](../../WebApp/kyro/lib/api/client.ts) reads the session and sends `Authorization: Bearer <access_token>` to the backend.
3. [`Backend/src/middleware/auth.ts`](../src/middleware/auth.ts) validates the JWT and sets `req.user`.
4. Route handlers call `services/*` — never raw Supabase from the frontend for app data.
5. After auth, Next middleware + [`post-auth.ts`](../../WebApp/kyro/lib/auth/post-auth.ts) send users without a profile to `/onboarding`.

Public exceptions:

- `GET /health` — health check
- `POST /api/chat` — landing demo (no auth)
- `POST /api/billing/webhook/:provider` — raw body webhook
- `GET /api/integrations/google/callback` — OAuth redirect

## Backend folder map

| Folder | Purpose |
|--------|---------|
| [`Backend/src/routes/`](../Backend/src/routes/) | HTTP handlers, Zod validation |
| [`Backend/src/services/ai/`](../Backend/src/services/ai/) | OpenRouter: planner, today companion, reflection, classifier |
| [`Backend/src/services/db/`](../Backend/src/services/db/) | Supabase accessors (one file per entity) |
| [`Backend/src/services/cache/`](../Backend/src/services/cache/) | Upstash ephemeral messages |
| [`Backend/src/services/integrations/`](../Backend/src/services/integrations/) | Google Calendar OAuth and sync |
| [`Backend/src/services/billing/`](../Backend/src/services/billing/) | Paddle / Stripe adapters |
| [`Backend/src/services/notifications/`](../Backend/src/services/notifications/) | Scheduler, email, push |
| [`Backend/src/prompts/`](../Backend/src/prompts/) | LLM system prompts |
| [`Backend/src/lib/`](../Backend/src/lib/) | dates, redis, supabase, crypto, errors |

Entry point: [`Backend/src/index.ts`](../Backend/src/index.ts) mounts routers and starts the scheduler on boot.

## WebApp folder map

| Folder | Purpose |
|--------|---------|
| [`WebApp/kyro/app/`](../../WebApp/kyro/app/) | App Router pages |
| [`WebApp/kyro/components/app/`](../../WebApp/kyro/components/app/) | Authenticated UI (Today, Calendar, Settings, …) |
| [`WebApp/kyro/components/onboarding/`](../../WebApp/kyro/components/onboarding/) | First-run flow (unload demo, vision, …) |
| [`WebApp/kyro/lib/api/`](../../WebApp/kyro/lib/api/) | Thin wrappers over `apiFetch` |
| [`WebApp/kyro/lib/auth/`](../../WebApp/kyro/lib/auth/) | Post-auth redirects, protected path lists |
| [`WebApp/kyro/lib/billing/`](../../WebApp/kyro/lib/billing/) | Checkout drivers (Paddle.js) |
| [`WebApp/kyro/lib/dictation-support.ts`](../../WebApp/kyro/lib/dictation-support.ts) | Browser STT capability detection |
| [`WebApp/kyro/middleware.ts`](../../WebApp/kyro/middleware.ts) | Session refresh and route guards |

Auth / onboarding gate: [flows/onboarding-and-auth.md](flows/onboarding-and-auth.md). Dictation: [flows/dictation.md](flows/dictation.md).

## Route mount table

| Mount | Router file |
|-------|-------------|
| `/api/chat` | `routes/chat.ts` |
| `/api/profile` | `routes/profile.ts` |
| `/api/goals` | `routes/goals.ts` |
| `/api/milestones` | `routes/milestones.ts` |
| `/api/tasks` | `routes/tasks.ts` |
| `/api/calendar` | `routes/calendar.ts` |
| `/api/schedule` | `routes/schedule.ts` |
| `/api/today` | `routes/today.ts` |
| `/api/plan` | `routes/plan.ts` |
| `/api/brain-dumps` | `routes/brain-dumps.ts` |
| `/api/journal` | `routes/journal.ts` |
| `/api/reminders` | `routes/reminders.ts` |
| `/api/preferences` | `routes/preferences.ts` |
| `/api/notifications` | `routes/notifications.ts` |
| `/api/integrations` | `routes/integrations/` |
| `/api/billing` | `routes/billing.ts` |
| `/api/billing/webhook/:provider` | `routes/billing-handlers.ts` |

## Scheduler (60s tick)

Started from [`Backend/src/index.ts`](../Backend/src/index.ts) via `startScheduler()`.

```mermaid
flowchart TD
  tick[Every 60s tick] --> reminders[processDueReminders]
  tick --> planning[processScheduledPlanning]
  tick --> digest[processDailyDigests]
  tick --> evening[processEveningReflection]
  tick --> deadlines[processDeadlines]
  planning --> runPlan[runPlanningForUser]
  planning --> note[At sleep_time minus 1h in user TZ]
  digest --> note2[At wake_up_time]
  evening --> note3[At work_end or sleep minus 2h]
```

Implementation: [`Backend/src/services/notifications/scheduler.ts`](../Backend/src/services/notifications/scheduler.ts).

Log prefixes: `[scheduler]`, `[planner]`.

## AI entry points

| Feature | Service | Prompt |
|---------|---------|--------|
| Landing chat | `services/openrouter.ts` | demo script |
| Today companion | `services/ai/today-companion.ts` | `prompts/today-companion.ts` |
| Daily planner | `services/ai/planner.ts` | `prompts/planner.ts` |
| Journal reflection | `services/ai/reflection.ts` | `prompts/reflection.ts` |
| Shared LLM | `services/ai/llm.ts` | OpenRouter JSON/text |

All authenticated AI uses `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`.

## Related docs

- [data-model.md](data-model.md) — tables, Inbox goal, constraints
- [flows/onboarding-and-auth.md](flows/onboarding-and-auth.md) — profile gate and redirects
- [flows/dictation.md](flows/dictation.md) — browser voice dictation
- [flows/](flows/) — other feature-specific sequence diagrams
- [../AGENTS.md](../AGENTS.md) — backend coding conventions for agents

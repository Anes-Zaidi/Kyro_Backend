# AGENTS.md — Kyro Backend

Root conventions: [`../AGENTS.md`](../AGENTS.md). Full API/env docs: [`README.md`](README.md).

## Inbox goal

`ensureInboxGoal` in `src/services/db/goals.ts` is the single source of truth for the system **"Inbox"** goal.

- Prefer `profile.inbox_goal_id` when it matches an Inbox-titled goal.
- Otherwise pick the oldest Inbox goal by `created_at`.
- Create a new Inbox goal only if none exist.
- Link `inbox_goal_id` on the profile **only when a profile row already exists**.
- **Never** call `.maybeSingle()` on `title = 'Inbox'` — duplicate rows cause `PGRST116` and break `GET /api/tasks`.

`getOrCreateInboxGoal` in `src/services/ai/brain-dump-router.ts` must delegate to `ensureInboxGoal` (do not create a second Inbox path that upserts a stub profile during onboarding).

## Onboarding / profile

- Onboarding unload may create brain dumps and Inbox goals **before** `finish()` creates the real profile via `updateProfile` / `upsertProfile`.
- Creating a stub profile mid-onboarding ejects the user from `/onboarding` (middleware sees a profile → `/today`).

## Tasks board

`GET /api/tasks` calls `ensureInboxMilestone` → `ensureInboxGoal`. Keep Inbox resolution resilient to duplicates.

## Tests & types

- `npm test` (vitest) before shipping backend logic changes.
- After SQL migrations: `npm run get-types`.

## Docs

| Doc | Topic |
|-----|--------|
| [docs/architecture.md](docs/architecture.md) | Request lifecycle, folders |
| [docs/data-model.md](docs/data-model.md) | Tables, Inbox, constraints |
| [docs/flows/onboarding-and-auth.md](docs/flows/onboarding-and-auth.md) | Profile gate |
| [docs/flows/dictation.md](docs/flows/dictation.md) | Browser STT (frontend; no Whisper yet) |
| [docs/flows/today-and-planning.md](docs/flows/today-and-planning.md) | Planning |
| [docs/flows/billing.md](docs/flows/billing.md) | Paddle |
| [docs/flows/calendar-sync.md](docs/flows/calendar-sync.md) | Google Calendar |
| [docs/flows/journal-and-cache.md](docs/flows/journal-and-cache.md) | Journal privacy |

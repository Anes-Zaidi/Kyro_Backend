# Data model

Types are generated from Supabase: `npm run get-types` in Backend → [`Backend/src/types/database.types.ts`](../Backend/src/types/database.types.ts).

## Entity relationship (core)

```mermaid
erDiagram
  profiles ||--o{ goals : has
  goals ||--o{ milestones : has
  milestones ||--o{ tasks : has
  profiles ||--o{ schedule_items : has
  profiles ||--o{ planning_runs : has
  planning_runs ||--o{ schedule_items : generates
  tasks ||--o| schedule_items : optional
  profiles ||--o{ daily_agent_outputs : caches
  profiles ||--o{ journal_entries : has
  profiles ||--o{ oauth_connections : has
  profiles ||--o{ calendar_events : has
  profiles ||--o{ brain_dumps : has
  profiles ||--o{ reminders : has
  profiles ||--o{ learned_preferences : has
```

## Table cheat sheet

| Table | Purpose |
|-------|---------|
| `profiles` | User settings: timezone, sleep/wake, planning_mode, subscription |
| `life_areas` | Goal categories (color, icon) |
| `goals` | Long-term outcomes with priority and progress |
| `milestones` | Sub-goals under a goal |
| `tasks` | Action items under milestones |
| `schedule_items` | Time blocks on the calendar (AI-planned or linked to tasks/events) |
| `planning_runs` | Audit log of each AI planning session |
| `calendar_events` | Imported or manual calendar entries |
| `daily_agent_outputs` | Per-day AI cache slots in Postgres |
| `journal_entries` | Private journal text and mood |
| `brain_dumps` | Inbox captures with classification |
| `reminders` | Standalone reminders |
| `learned_preferences` | AI-extracted user patterns |
| `oauth_connections` | Encrypted tokens (Google, etc.) |
| `billing_events` | Webhook idempotency |
| `notification_preferences` | Per-channel notification toggles |
| `push_subscriptions` | Web Push endpoints |

## `daily_agent_outputs` slots

| Slot | Used for |
|------|----------|
| `night` | Opening message / plan summary tied to nightly planning |
| `evening` | Journal reflection prompt |
| `morning` | Reserved for morning-specific outputs |

Unique key: `(user_id, local_date, slot)`.

## `planning_trigger` (on `planning_runs`)

Includes: `scheduled_nightly`, `scheduled_weekly`, `preference_change`, `evening_reflection`, and others per enum in database types.

## `schedule_items` constraint

After migration `20260703230000_schedule_items_allow_ai_blocks.sql`:

```sql
CHECK (
  end_at > start_at
  AND (
    task_id IS NOT NULL
    OR calendar_event_id IS NOT NULL
    OR planning_run_id IS NOT NULL
  )
)
```

AI-generated breaks and focus blocks have `planning_run_id` set but may have null `task_id` and `calendar_event_id`. Manual inserts must satisfy the same rule.

## Privacy boundaries

| Data | Sent to LLM? |
|------|----------------|
| Journal `content` / `mood` | **Never** |
| Completed schedule item **titles** (reflection) | Yes |
| Goals, tasks, preferences, profile | Yes (planning / today companion) |
| Brain dump raw text | Yes (classification flow) |

The journal UI trust copy depends on [`Backend/src/services/ai/reflection.ts`](../Backend/src/services/ai/reflection.ts) only reading schedule titles — do not add journal content to reflection or planner prompts.

## Migrations (canonical path)

| File | Summary |
|------|---------|
| `20260703000000_feature_expansion.sql` | Brain dumps, journal, reminders, preferences, Google sync columns |
| `20260703120000_subscription_fields.sql` | Subscription columns on profiles |
| `20260703130000_billing_provider_enum.sql` | Billing provider enum |
| `20260703140000_planning_and_agent_outputs.sql` | Planning mode, weekly day, `daily_agent_outputs` |
| `20260703230000_schedule_items_allow_ai_blocks.sql` | Relax check for AI-only blocks |

Apply via Supabase SQL editor or CLI against project `pbxtmhzikhwsqitwxuoe`.

## Related docs

- [flows/today-and-planning.md](flows/today-and-planning.md)
- [flows/journal-and-cache.md](flows/journal-and-cache.md)

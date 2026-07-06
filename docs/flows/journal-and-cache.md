# Journal and cache layers

## Journal tab

```mermaid
sequenceDiagram
  participant UI as JournalTab
  participant API as /api/journal
  participant PG as Postgres
  participant LLM as OpenRouter

  UI->>API: GET /journal/today
  API->>PG: journal_entries today
  API->>PG: daily_agent_outputs evening slot
  alt cached reflectionPrompt
    PG-->>API: prompt
  else generate
    API->>LLM: reflection from completed schedule titles only
    LLM-->>API: prompt
  end
  API-->>UI: entry + reflectionPrompt
  UI->>API: PATCH /journal/today debounced autosave
  API->>PG: upsert entry
```

Key files:

- Frontend: [`WebApp/kyro/components/app/journal-tab.tsx`](../../WebApp/kyro/components/app/journal-tab.tsx)
- Backend: [`Backend/src/routes/journal.ts`](../../Backend/src/routes/journal.ts), [`Backend/src/services/ai/reflection.ts`](../../Backend/src/services/ai/reflection.ts)

### React hooks rule

All hooks (`useMemo`, etc.) must run **before** any conditional early return (e.g. loading state). See journal-tab fix pattern.

### Privacy

Journal `content` and `mood` are **never** sent to the LLM. Reflection only reads **completed schedule item titles**.

## Evening reflection scheduler

At `preferred_work_end` or `sleep_time − 2h` ([`scheduler.ts`](../../Backend/src/services/notifications/scheduler.ts)):

1. Generate reflection prompt via `generateReflectionPrompt`
2. Store in `daily_agent_outputs` (`evening` slot)
3. Optional push/email via `evening_reflection` notification

## Cache layers compared

Three layers serve different purposes on the Today page:

```mermaid
flowchart TB
  subgraph client [Browser]
    LS[localStorage date keys]
  end
  subgraph server [Backend]
    Redis[Upstash Redis 48h TTL]
    PG[daily_agent_outputs Postgres]
  end
  LS -->|instant reload UX| UI[Today subtitle]
  Redis -->|cross-device same day| API[getTodayOpening]
  PG -->|durable plan artifacts| API
  API -->|LLM once on miss| LLM[OpenRouter]
```

| Layer | Key / location | TTL | Purpose |
|-------|----------------|-----|---------|
| **localStorage** | `kyro-today-sub:YYYY-MM-DD` | Until midnight local | Instant subtitle on reload |
| **Upstash** | `ephemeral:today-opening:{userId}:{date}` | 48 hours | Server-side subtitle cache |
| **Postgres** | `daily_agent_outputs` slot `night` | Until overwritten | Opening tied to planning run |

Read order in `getTodayOpening`: Redis → Postgres `night` → LLM → write Redis.

Planning pre-warm: `storeOpeningMessage` writes both Postgres and Redis.

## Upstash optional degradation

If `UPSTASH_REDIS_REST_URL` / `TOKEN` are unset, [`getRedis()`](../../Backend/src/lib/redis.ts) returns null and caching is skipped — subtitle may regenerate on each request until Redis is configured.

## Related docs

- [today-and-planning.md](today-and-planning.md)
- [data-model.md](../data-model.md)

# Google Calendar sync

## OAuth connect

```mermaid
sequenceDiagram
  participant UI as Settings or Calendar
  participant API as GET /integrations/google/connect
  participant Google as Google OAuth
  participant CB as GET /integrations/google/callback

  UI->>API: connect authenticated
  API-->>UI: redirect URL
  UI->>Google: user consents
  Google->>CB: code + state
  CB->>CB: exchangeCode store encrypted tokens
  CB->>CB: syncWeek initial import
  CB-->>UI: redirect app settings or calendar
```

Callback is **public** (no JWT); secured via OAuth `state`.

Key file: [`Backend/src/services/integrations/google-calendar.ts`](../../Backend/src/services/integrations/google-calendar.ts)

### Redirect URI (required)

Google Cloud Console → OAuth client → authorized redirect URI:

```
http://localhost:4000/api/integrations/google/callback
```

Must match `GOOGLE_REDIRECT_URI` in `Backend/.env`.

## Import (Google → Kyro)

```mermaid
flowchart LR
  Google[Google Calendar API] --> import[importEvents]
  import --> CE[calendar_events table]
  CE --> UI[Calendar view week grid]
```

- Triggered on connect, manual sync (`POST /integrations/google/sync`), calendar GET when connected, **Today GET** via `refreshCalendarIfStale` (if `last_sync_at` older than 20 minutes), and the **scheduler** (same helper, capped users per tick)
- All-day events stored at noon UTC for consistent local display
- Week overlap query: [`Backend/src/services/db/calendar.ts`](../../Backend/src/services/db/calendar.ts)
- **Tombstones:** cancelled or missing Google events are removed from `calendar_events` (synced rows only)
- `refreshCalendarIfStale` also best-effort imports the following week so biweekly/weekly planning stays accurate

## Automatic resync

No Google push webhooks in v1. Freshness is throttled:

| Trigger | Behavior |
|---------|----------|
| Scheduler (~60s) | Up to a few connected users per tick with stale `last_sync_at` |
| `GET /api/today` | Fire-and-forget stale refresh |
| Manual / Calendar page / pre-plan | Unchanged |

## Export (Kyro → Google)

After AI planning, each new `schedule_item` is exported if Google is connected:

```
generatePlan → upsertScheduleItems → await exportScheduleItems (with profile timeZone)
```

On replan, old exported Google events for replaced schedule rows are deleted before the day wipe.

### Manual edits from Calendar UI

| Save action | Kyro table | Google API |
|-------------|------------|------------|
| Edit amber block | `schedule_items` | `exportScheduleItem` — insert or patch via `google_event_id` |
| Edit sage block | `calendar_events` | `exportCalendarEvent` — patch via `external_id` |

API responses include `google_sync: "ok" \| "skipped" \| "failed"`.

Failures are logged — they do not fail Kyro saves.

## Token storage

Encrypted in `oauth_connections` via [`Backend/src/lib/crypto.ts`](../../Backend/src/lib/crypto.ts). Requires `ENCRYPTION_KEY` in Backend env.

## Frontend

- [`WebApp/kyro/components/app/google-calendar-card.tsx`](../../WebApp/kyro/components/app/google-calendar-card.tsx) — connect + sync with import/export counts
- [`WebApp/kyro/components/app/calendar-view.tsx`](../../WebApp/kyro/components/app/calendar-view.tsx) — week grid, click-to-edit, Google sync toast
- [`WebApp/kyro/components/app/schedule-item-editor.tsx`](../../WebApp/kyro/components/app/schedule-item-editor.tsx)
- [`WebApp/kyro/components/app/calendar-event-editor.tsx`](../../WebApp/kyro/components/app/calendar-event-editor.tsx)

## Env vars

| Variable | Purpose |
|----------|---------|
| `GOOGLE_CLIENT_ID` | OAuth client |
| `GOOGLE_CLIENT_SECRET` | OAuth secret |
| `GOOGLE_REDIRECT_URI` | Must match Console |

## Related docs

- [today-and-planning.md](today-and-planning.md) — schedule_items lifecycle

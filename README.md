# Kyro Backend

Express API for Kyro. Handles auth validation, Postgres via Supabase service role, AI (OpenRouter), billing webhooks, Google Calendar, notifications, and the background scheduler.

Default URL: `http://localhost:4000`

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Nodemon + ts-node (hot reload) |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run compiled `dist/index.js` |
| `npm run get-types` | Regenerate Supabase types → `src/types/database.types.ts` |

## Health check

```
GET /health → { "status": "ok" }
```

## API routes

| Mount | Auth | Purpose |
|-------|------|---------|
| `/api/chat` | No | Landing demo chat |
| `/api/profile` | Yes | Profile CRUD, planning prefs |
| `/api/goals` | Yes | Goals |
| `/api/milestones` | Yes | Milestones |
| `/api/tasks` | Yes | Tasks |
| `/api/calendar` | Yes | Calendar events + sync on GET |
| `/api/schedule` | Yes | Schedule items |
| `/api/today` | Yes | Today dashboard, opening, companion chat |
| `/api/plan` | Yes | Manual immediate planning |
| `/api/brain-dumps` | Yes | Brain dump inbox |
| `/api/journal` | Yes | Journal + reflection prompt |
| `/api/reminders` | Yes | Reminders |
| `/api/preferences` | Yes | Learned preferences |
| `/api/notifications` | Yes | Push subscribe, preferences |
| `/api/integrations` | Yes | Integration status |
| `/api/integrations/google/*` | Mixed | OAuth connect/callback/sync |
| `/api/billing` | Yes | Checkout, portal, status |
| `/api/billing/webhook/:provider` | Signature | Paddle/Stripe webhooks |

Route registration: [`src/index.ts`](src/index.ts)

## Environment variables

### Core

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | Default `4000` |
| `CORS_ORIGIN` | No | Default `http://localhost:3000` |
| `APP_URL` | Yes | Frontend URL for redirects |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Yes | Service role key (server only) |
| `SUPABASE_JWKS_URL` | Yes | JWT validation |
| `ENCRYPTION_KEY` | Yes | 32-byte hex for OAuth token encryption |

### PostHog analytics (optional)

| Variable | Description |
|----------|-------------|
| `POSTHOG_API_KEY` | Server-side PostHog project key; analytics are disabled when unset |
| `POSTHOG_HOST` | Optional PostHog host; defaults to `https://us.i.posthog.com` |

### OpenRouter (AI)

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENROUTER_API_KEY` | Yes | API key |
| `OPENROUTER_MODEL` | Yes | Model id — use `openai/gpt-4o-mini` in production |

### AI credits

| Variable | Required | Description |
|----------|----------|-------------|
| `LAUNCH_FREE_PERIOD` | Launch | `true` → all users get launch allowance; blocks checkout |
| `AI_CREDITS_LAUNCH_ALLOWANCE` | Launch | Default `100` during launch |
| `AI_CREDITS_FREE_MONTHLY` | After launch | Default `50` |
| `AI_CREDITS_PRO_MONTHLY` | After launch | Default `500` |

### Billing (Paddle default)

| Variable | Required | Description |
|----------|----------|-------------|
| `BILLING_PROVIDER` | Yes | `paddle` or `stripe` |
| `BILLING_PRICE_PRO_MONTHLY` | Yes | Early Access monthly `pri_*` ($8.90) |
| `BILLING_PRICE_PRO_ANNUAL` | Yes | Early Access annual `pri_*` ($78.90) |
| `PADDLE_API_KEY` | If paddle | Server API |
| `PADDLE_CLIENT_TOKEN` | If paddle | Passed to frontend checkout session |
| `PADDLE_WEBHOOK_SECRET` | If paddle | Webhook verification |
| `PADDLE_ENV` | No | `sandbox` or `production` |

### Upstash Redis (optional)

| Variable | Required | Description |
|----------|----------|-------------|
| `UPSTASH_REDIS_REST_URL` | No | Today opening cache |
| `UPSTASH_REDIS_REST_TOKEN` | No | Degrades gracefully if missing |

### Google Calendar

| Variable | Required | Description |
|----------|----------|-------------|
| `GOOGLE_CLIENT_ID` | For sync | OAuth client |
| `GOOGLE_CLIENT_SECRET` | For sync | OAuth secret |
| `GOOGLE_REDIRECT_URI` | For sync | `http://localhost:4000/api/integrations/google/callback` |

### Notifications (optional)

| Variable | Description |
|----------|-------------|
| `RESEND_API_KEY` | Email |
| `RESEND_FROM_EMAIL` | Sender |
| `VAPID_PUBLIC_KEY` | Web Push |
| `VAPID_PRIVATE_KEY` | Web Push |
| `VAPID_SUBJECT` | e.g. `mailto:you@example.com` |

## Migrations

Canonical folder: [`supabase/migrations/`](supabase/migrations/)

Apply new migrations in Supabase SQL editor or:

```bash
supabase db push
```

After schema changes:

```bash
npm run get-types
```

| Migration | Description |
|-----------|-------------|
| `20260703000000_feature_expansion.sql` | Brain dumps, journal, reminders, Google columns |
| `20260703120000_subscription_fields.sql` | Subscription on profiles |
| `20260703130000_billing_provider_enum.sql` | Billing provider enum |
| `20260703140000_planning_and_agent_outputs.sql` | Planning prefs, daily_agent_outputs |
| `20260703230000_schedule_items_allow_ai_blocks.sql` | AI break blocks in schedule_items |

## Scheduler

Starts automatically on `npm start`. Runs every **60 seconds**:

1. Due reminders → notify
2. Scheduled planning (sleep − 1h, timezone-aware)
3. Morning digest (wake_up_time)
4. Evening reflection prompt
5. Deadline warnings (24h window)

File: [`src/services/notifications/scheduler.ts`](src/services/notifications/scheduler.ts)

Watch logs: `[scheduler]`, `[planner]`.

## Project docs

- [Root README](../README.md)
- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [Flow docs](docs/flows/)
- [AGENTS.md](AGENTS.md) / [CLAUDE.md](CLAUDE.md) — backend agent conventions
- [Root AGENTS.md](../AGENTS.md) — monorepo conventions

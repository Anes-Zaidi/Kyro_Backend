# Kyro launch checklist

Use this before opening public signup.

## Infrastructure

- [ ] Backend live on Railway; frontend on Vercel
- [ ] `APP_URL`, `CORS_ORIGIN`, `GOOGLE_REDIRECT_URI` set for production domains
- [ ] Supabase auth redirect URLs include production frontend URL
- [ ] Google OAuth consent screen authorized domains updated
- [ ] `LAUNCH_FREE_PERIOD=true` on Railway
- [ ] `AI_CREDITS_LAUNCH_ALLOWANCE=100` on Railway
- [ ] `NEXT_PUBLIC_LAUNCH_FREE_PERIOD=true` on Vercel
- [ ] `AI_CREDITS_FREE_MONTHLY=50` on Railway (used when launch ends)
- [ ] `AI_CREDITS_PRO_MONTHLY=500` on Railway (used when launch ends)
- [ ] `OPENROUTER_MODEL=openai/gpt-4o-mini` on Railway
- [ ] Migration `20260704140000_ai_credits.sql` applied on prod Supabase
- [ ] `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `APP_URL` set on Railway (reminder emails)
- [ ] Resend domain verified; reminder email smoke test passes (due in ~2 min → inbox)

## Abuse controls

### AI credits (primary)

- [ ] All users: **100 credits/mo** during launch (`LAUNCH_FREE_PERIOD`)
- [ ] Settings → AI credits shows used / remaining (100 allowance)
- [ ] Credits at 0 → **402** with reset message (no upgrade pitch)
- [ ] `POST /api/billing/checkout` → **403** during launch

### Rate limits (burst safety net)

| Route | Limit | Expected response |
|-------|-------|-------------------|
| `POST /api/chat` (landing demo) | 15/hr per IP | **429** |
| `POST /api/today/chat` | 60/hr per user | **429** |
| `POST /api/plan` | 20/hr per user | **429** |
| `POST/PATCH /api/journal/*` | 120/hr per user | **429** |
| Other AI POST/PATCH (brain-dumps, etc.) | 60/hr per user | **429** |

QA:

- [ ] Landing demo: 16th request in an hour from same IP → 429
- [ ] 429 message distinct from 402 credits exhausted

Env overrides (optional tuning without code changes):

- `RATE_LIMIT_DEMO_CHAT`
- `RATE_LIMIT_TODAY_CHAT`
- `RATE_LIMIT_PLAN`
- `RATE_LIMIT_JOURNAL`
- `RATE_LIMIT_AI_ROUTES`

## Core product loop

Use the [feature shipping checklist](../../docs/shipping/feature-checklist.md) for every user-facing change.

**V1 loop (brain dump focus):**

- [ ] Sign up → **conversion onboarding** → `/today?welcome=1` (not bounced to `/` mid-flow)
- [ ] Auth without profile: `/`, `/login`, `/signup` redirect to `/onboarding`
- [ ] Onboarding unload: brain dump works **without** creating a stub profile / ejecting to `/today`
- [ ] Mic dictation (Chrome/Edge): Listening… + interim/final text; Firefox/Safari: disabled + type instead
- [ ] Onboarding: real brain dump classify (1 credit)
- [ ] Onboarding: no plan picker / checkout during launch
- [ ] Guided tour: all steps advance (typewriter demo → review → follow-up chips → tabs)
- [ ] Tour demo confirm → item visible in Tasks, Ideas, Goals, or Reminders
- [ ] Tasks tour: demo inbox tasks + Reminders tab (email when due)
- [ ] Goals tour: demo goal breakdown with follow-up chips → real milestones
- [ ] `GET /api/tasks` succeeds even if user has duplicate Inbox goals
- [ ] Classification failure → retry button works
- [ ] Confirm/dismiss API failure → inline error on row
- [ ] Home is one unified chat (unload + plan); no separate Unload tab
- [ ] Unload in chat → item cards appear inline → confirm/dismiss → plan-after-unload chip
- [ ] Plan day → schedule appears + optional Google export
- [ ] Missed-item chips: remove / reschedule flow
- [ ] "Yes" to schedule adjustment replans successfully (no false success)
- [ ] Calendar in primary nav; `/calendar` loads week grid; hour column shows **0 AM … 11 PM** (24 slots); morning and evening events position correctly
- [ ] Calendar edits sync to Google when connected

**Deferred to v1.1 (keep hidden in UI):**

- Initial `triggerPlan("initial")` on onboarding

## Legal & billing

- [ ] Privacy Policy at `/privacy`
- [ ] Terms at `/terms`
- [ ] Refund policy at `/refunds`
- [ ] Links on signup form, landing footer, Settings → Help
- [ ] Pricing at `/pricing` shows **Free during launch** (no dollar amounts)
- [ ] Landing: no pricing section; header has no Pricing anchor
- [ ] Paddle checkout QA **deferred** until `LAUNCH_FREE_PERIOD=false`

## CI

- [ ] GitHub Actions CI green on `main` (Backend test + build, Frontend build)

## Optional observability

- [ ] Sentry (or similar) for 402/429/planning failures
- [ ] Railway/Vercel health checks on `/health`

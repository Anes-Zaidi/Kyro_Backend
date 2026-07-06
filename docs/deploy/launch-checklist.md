# Kyro launch checklist

Use this before opening public signup.

## Infrastructure

- [ ] Backend live on Railway; frontend on Vercel
- [ ] `APP_URL`, `CORS_ORIGIN`, `GOOGLE_REDIRECT_URI` set for production domains
- [ ] Supabase auth redirect URLs include production frontend URL
- [ ] Google OAuth consent screen authorized domains updated
- [ ] `AI_CREDITS_FREE_MONTHLY=50` on Railway
- [ ] Migration `20260704140000_ai_credits.sql` applied on prod Supabase
- [ ] `PADDLE_ENV=sandbox` (or `production` when ready) + webhook URL on Railway

## Abuse controls

### AI credits (primary)

- [ ] Free user: credits decrement on Today chat / plan / reflection
- [ ] Settings → AI credits shows used / remaining
- [ ] Credits at 0 → **402** with clear message (not generic 500)
- [ ] Pro sandbox: unlimited credits after Paddle webhook tier update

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

- [ ] Sign up → onboarding → Today
- [ ] Plan day → schedule appears + optional Google export
- [ ] Missed-item chips: remove / reschedule flow
- [ ] Calendar edits sync to Google when connected
- [ ] “Yes” to schedule adjustment replans successfully (no false success)

## Legal & billing

- [ ] Privacy Policy at `/privacy`
- [ ] Terms at `/terms`
- [ ] Links on signup form, landing footer, Settings → Help
- [ ] Onboarding Pro → Paddle sandbox checkout + sandbox badge visible
- [ ] Paddle webhook updates `subscription_tier` to `pro`

## CI

- [ ] GitHub Actions CI green on `main` (Backend test + build, Frontend build)

## Optional observability

- [ ] Sentry (or similar) for 402/429/planning failures
- [ ] Railway/Vercel health checks on `/health`

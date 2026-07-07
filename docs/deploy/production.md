# Production deployment

## Hosting

| Component | Platform |
|-----------|----------|
| Frontend (`WebApp/kyro`) | Vercel |
| Backend (`Backend`) | Railway (single instance; scheduler runs in-process) |
| Database & Auth | Supabase |

## Environment matrix

### Railway (Backend)

| Variable | Required | Notes |
|----------|----------|-------|
| `PORT` | Auto | Railway sets this |
| `CORS_ORIGIN` | Yes | Production frontend URL(s), comma-separated |
| `APP_URL` | Yes | Public frontend URL |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service role (server only) |
| `OPENROUTER_API_KEY` | Yes | LLM provider |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Yes | Calendar OAuth |
| `GOOGLE_REDIRECT_URI` | Yes | `https://<backend>/api/integrations/google/callback` |
| `PADDLE_API_KEY` / `PADDLE_CLIENT_TOKEN` / `PADDLE_WEBHOOK_SECRET` | Yes | Billing |
| `PADDLE_ENV` | Yes | `sandbox` at launch |
| `LAUNCH_FREE_PERIOD` | Yes (launch) | Set `true` — 100 credits for all, blocks checkout |
| `AI_CREDITS_LAUNCH_ALLOWANCE` | Yes (launch) | Default `100` |
| `AI_CREDITS_FREE_MONTHLY` | After launch | Default `50` |
| `AI_CREDITS_PRO_MONTHLY` | After launch | Default `500` |
| `OPENROUTER_MODEL` | Yes | `openai/gpt-4o-mini` in production |
| `RATE_LIMIT_*` | No | See launch checklist |

### Vercel (Frontend)

| Variable | Required | Notes |
|----------|----------|-------|
| `NEXT_PUBLIC_BACKEND_API_URL` | Yes | Railway backend URL |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Anon key (public) |
| `NEXT_PUBLIC_PADDLE_ENV` | No | `sandbox` shows sandbox billing badge |
| `NEXT_PUBLIC_LAUNCH_FREE_PERIOD` | Yes (launch) | Set `true` to hide billing UI |

### Supabase

- Auth → URL configuration: site URL + redirect URLs for production frontend
- Apply all migrations including `20260704140000_ai_credits.sql`

## Paddle webhook

Point Paddle sandbox webhook to:

```
https://<railway-backend>/api/billing/webhook/paddle
```

Use raw body — already configured in `Backend/src/index.ts` before JSON parser.

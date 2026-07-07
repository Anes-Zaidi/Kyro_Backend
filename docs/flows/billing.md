# Billing (Paddle)

Default provider: `BILLING_PROVIDER=paddle`. Stripe uses the same adapter pattern.

## Early Access pricing (v1)

| | Early access (charge now) | Standard (future) |
|--|---------------------------|-------------------|
| Monthly | **$8.90** | $14 |
| Annual | **$78.90** | $120 |

**Paddle setup (manual):**

1. Create product **Kyro Pro — Early Access** in Paddle dashboard
2. Create prices at **$8.90/month** and **$78.90/year** (14-day trial on price if available)
3. Set env `BILLING_PRICE_PRO_MONTHLY` and `BILLING_PRICE_PRO_ANNUAL` to the new `pri_*` IDs
4. Do **not** activate $14/$120 prices until v1.1
5. Verify sandbox checkout shows $8.90 / $78.90 before going live

**Grandfathering:** monthly Early Access locked 12 months; annual locked 3 years from first paid charge (see Terms).

## AI credits

| Tier | Credits/mo | Env |
|------|------------|-----|
| Free | 50 | `AI_CREDITS_FREE_MONTHLY=50` |
| Pro | 500 | `AI_CREDITS_PRO_MONTHLY=500` |

1 credit = 1 LLM call. Pro uses the same `ai_credits_used` counter as Free; allowance comes from tier.

Backend: [`Backend/src/config/credits.ts`](../../Backend/src/config/credits.ts), [`Backend/src/services/credits.ts`](../../Backend/src/services/credits.ts)

## Checkout flow

```mermaid
sequenceDiagram
  participant UI as ProCheckoutButton
  participant API as POST /api/billing/checkout
  participant Paddle as Paddle.js overlay

  UI->>API: interval monthly or annual
  API-->>UI: session priceId clientConfig
  UI->>Paddle: Checkout.open items priceId quantity
  Note over Paddle: Do NOT pass productId
  Paddle-->>UI: payment complete
  UI->>UI: redirect successUrl settings
```

### Paddle checkout rules

- Items must be **`{ priceId, quantity: 1 }` only**
- Do **not** pass `productId` — Paddle Billing rejects it (`validation.no_validation_set`)
- Price IDs come from env: `BILLING_PRICE_PRO_MONTHLY`, `BILLING_PRICE_PRO_ANNUAL` (`pri_*`)

Backend: [`Backend/src/services/billing/providers/paddle.ts`](../../Backend/src/services/billing/providers/paddle.ts)  
Frontend: [`WebApp/kyro/lib/billing/checkout-drivers/paddle.ts`](../../WebApp/kyro/lib/billing/checkout-drivers/paddle.ts)

### Sandbox setup

1. Paddle sandbox dashboard → **Checkout → Default payment link** → `http://localhost:3000`
2. Env: `PADDLE_CLIENT_TOKEN`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_ENV=sandbox`

## Webhook → subscription state

```mermaid
flowchart LR
  webhook[Paddle webhook] --> verify[verifyWebhook signature]
  verify --> dedupe[billing_events insert]
  dedupe --> map[mapSubscriptionToUpdate]
  map --> profile[profiles subscription fields]
```

Webhook route: `POST /api/billing/webhook/paddle` (raw body, before JSON parser).

Handler: [`Backend/src/routes/billing-handlers.ts`](../../Backend/src/routes/billing-handlers.ts)

Profile fields updated: `subscription_tier`, `subscription_status`, `billing_provider`, `billing_customer_id`, `billing_subscription_id`, `billing_price_id`, `billing_interval`.

## Pro gating

Weekly planning requires `subscription_tier === "pro"`. Checked in [`run-planning.ts`](../../Backend/src/services/ai/run-planning.ts) and settings UI.

## Env vars (Backend)

| Variable | Purpose |
|----------|---------|
| `BILLING_PROVIDER` | `paddle` or `stripe` |
| `BILLING_PRICE_PRO_MONTHLY` | Paddle Early Access monthly `pri_*` ($8.90) |
| `BILLING_PRICE_PRO_ANNUAL` | Paddle Early Access annual `pri_*` ($78.90) |
| `AI_CREDITS_FREE_MONTHLY` | Free tier allowance (default 50) |
| `AI_CREDITS_PRO_MONTHLY` | Pro tier allowance (default 500) |
| `OPENROUTER_MODEL` | Use `openai/gpt-4o-mini` in production |
| `PADDLE_API_KEY` | Server API |
| `PADDLE_CLIENT_TOKEN` | Frontend overlay init |
| `PADDLE_WEBHOOK_SECRET` | Webhook verification |
| `PADDLE_ENV` | `sandbox` or `production` |
| `APP_URL` | Checkout success redirect base |

Full list: [Backend/README.md](../../Backend/README.md).

## Related docs

- [WebApp/kyro/lib/billing/](../../WebApp/kyro/lib/billing/)
- [WebApp/kyro/lib/pricing.ts](../../WebApp/kyro/lib/pricing.ts)

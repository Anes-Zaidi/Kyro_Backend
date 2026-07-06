# Billing (Paddle)

Default provider: `BILLING_PROVIDER=paddle`. Stripe uses the same adapter pattern.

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
| `BILLING_PRICE_PRO_MONTHLY` | Paddle price ID |
| `BILLING_PRICE_PRO_ANNUAL` | Paddle price ID |
| `PADDLE_API_KEY` | Server API |
| `PADDLE_CLIENT_TOKEN` | Frontend overlay init |
| `PADDLE_WEBHOOK_SECRET` | Webhook verification |
| `PADDLE_ENV` | `sandbox` or `production` |
| `APP_URL` | Checkout success redirect base |

Full list: [Backend/README.md](../../Backend/README.md).

## Related docs

- [WebApp/kyro/lib/billing/](../../WebApp/kyro/lib/billing/)

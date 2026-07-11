# Product analytics

Kyro uses PostHog for in-product analytics. Browser analytics initialize only when
`NEXT_PUBLIC_POSTHOG_KEY` is set; server analytics are off when `POSTHOG_API_KEY`
is unset. Both clients fail open — analytics must never break API or UI.

Vercel Analytics stays for marketing traffic. PostHog owns authenticated product
behavior (where users go, what they use, friction, funnels).

## Privacy rules

- Never send chat, brain-dump, journal, calendar, task, goal, or note bodies.
- Prefer enums, counts, ids, duration buckets, char buckets, and booleans.
- Identify only by authenticated internal user id; do not attach email/name/tokens.
- Session replay is **off by default** (chat/journal risk). Enable only after a
  privacy review with masking.
- App must work with PostHog keys unset.

## Client helpers

- `WebApp/kyro/lib/analytics.ts` — `track`, `identify`, `reset`, `setPersonProps`,
  `trackScreen`, `charBucket`, `isFeatureEnabled`
- `trackScreen` fires `app_screen_viewed` on app-shell route changes
- Person props on profile load: `subscription_tier`, `planning_mode`,
  `onboarding_complete`

## Server events (`posthog-node`)

| Event | When | Props |
|-------|------|-------|
| `server_chat_intent` | After intent resolve | `intent`, `via`, `ambiguous` |
| `server_unload_classified` | After classify | `item_count`, `status` |
| `server_planning_run` | End of `runPlanning` | `mode`, `days_planned`, `trigger`, `empty`, `duration_ms_bucket` |
| `server_credits_consumed` | After credit consume | `action`, `cost` |
| `server_gcal_sync` | Stale refresh / sync | `ran`, `imported_bucket` |

`distinct_id = userId`. Fail open.

## Feature flag stub

- `intent-llm-enabled` — planned kill switch for the ambiguous-intent LLM verifier.
  Deterministic heuristic fallback must remain when the flag is off or unavailable.

---

## Dashboard: Product pulse (what’s working)

Build in PostHog UI:

- DAU / WAU; stickiness (DAU÷WAU)
- Screens ranked by `app_screen_viewed`
- Feature adoption (last 7d): % users with ≥1 of `chat_message_sent`,
  `unload_item_confirmed`, `plan_triggered`, `goal_journey_opened`,
  `calendar_sync_clicked`
- Intent mix: `chat_intent_resolved` pie by `intent` and `via`
- Unload confirm vs dismiss: `unload_item_confirmed` / `unload_item_shown`
  (and batch `unload_batch_resolved`)

## Dashboard: Friction (what’s not)

- Funnel drop-offs (below)
- Trends: `api_error`, `plan_failed`, `unload_sort_failed`, `credits_exhausted`,
  `dictation_failed`
- `chat_follow_up_ignored` rate by `prompt_id`
- `plan_empty` vs `plan_triggered` ratio
- `paywall_seen` without subsequent `checkout_started`

---

## Funnels (create in PostHog UI)

1. **Activation:** `signup_completed` → `onboarding_completed` → `today_opened` →
   `chat_message_sent` (within 1d)
2. **Core loop:** `chat_message_sent` → `unload_item_confirmed` → `plan_triggered`
3. **Capture quality:** `unload_started` → `unload_item_shown` →
   `unload_item_confirmed` (compare vs dismiss)
4. **Goals:** `goals_opened` → `goal_created` → `goal_breakdown_completed` →
   `goal_journey_opened`
5. **Calendar:** `settings_opened` → `calendar_connected` →
   `calendar_sync_clicked` / `plan_triggered`
6. **Monetization:** `paywall_seen` → `pricing_viewed` → `checkout_started` →
   `checkout_completed`
7. **Return:** first `plan_triggered` → `today_opened` again within 7d

## Paths / retention

- **Paths** starting at `today_opened` and `app_screen_viewed`
- **Retention:** weekly `chat_message_sent` and weekly `plan_triggered`
- **Stickiness:** days active with chat ÷ days active in week

## Cohorts

| Cohort | Definition |
|--------|------------|
| Power | ≥5 `chat_message_sent` in 7d |
| Planners | ≥3 `plan_triggered` in 14d |
| Dumpers | ≥3 `unload_item_confirmed` in 7d |
| Tourists | `app_screen_viewed` ≥3 screens, 0 `chat_message_sent` |
| Blocked | `credits_exhausted` or `paywall_seen` without conversion |

These are analytical segments only — never based on private content.

## Manual checks

- Intent cases still hold; PostHog gets `intent` + `via` (client + `server_chat_intent`)
- Navigate Today → Goals → Calendar → Settings: each fires `app_screen_viewed`
- Unload confirm/dismiss and plan success/empty/fail visible in Pulse + Friction
- No PII / message bodies in event props
- App healthy with PostHog keys unset

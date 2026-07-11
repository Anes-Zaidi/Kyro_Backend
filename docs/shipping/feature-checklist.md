# Feature shipping checklist

Copy this gate for every user-facing feature before merge or launch.

## Product / UX

- [ ] Happy path works for new user (signup → first value in <2 min)
- [ ] Error states: network, 402 credits, 429 rate limit — user-visible message
- [ ] Empty states copy reviewed
- [ ] Mobile + desktop smoke test

## Navigation & scope

- [ ] New routes added to `WebApp/kyro/components/app/app-shell.tsx` `NAV` (or intentionally omitted)
- [ ] Deep links / `WebApp/kyro/lib/auth/post-auth.ts` redirect updated
- [ ] New users: `?next=` only honored for app paths when profile exists (see [onboarding-and-auth](../flows/onboarding-and-auth.md))
- [ ] Deferred v1.1 features commented/hidden consistently
- [ ] If mic/dictation touched: Chrome/Edge + unsupported-browser messaging ([dictation](../flows/dictation.md))
- [ ] If Inbox / tasks board touched: `ensureInboxGoal` handles duplicate Inbox rows (no `.maybeSingle()` on title)

## Guided tour

Required for any change touching Today, nav, or anchored UI.

- [ ] Every tour step anchor has `data-tour="…"` on a **visible** element (not `display:none` panel)
- [ ] Step copy matches current UI (no references to hidden tabs)
- [ ] `WebApp/kyro/lib/tours/registry.ts` updated; `TOUR_CHAIN` matches visible pages
- [ ] Auto-start: onboarding `welcome=1` path tested
- [ ] Settings → Replay tours works
- [ ] Tab/route switches: anchor visible before spotlight (timing)
- [ ] Tour demo endpoints seed visible anchors before spotlight step (`/api/tours/demo-unload`, `/api/tours/seed-workspace`)

## Reminder email

- [ ] `RESEND_*` + `APP_URL` set in staging/production
- [ ] Settings → Notifications: Reminders email toggle works (including `evening_reflection`)
- [ ] Due reminder sends email before marking completed (scheduler smoke test)

## Backend / AI

- [ ] New AI endpoints: Zod schema, credits action, rate limit
- [ ] Migration + `npm run get-types` if DB changed
- [ ] Backend tests for schema/validation

## Docs & agents

- [ ] Flow doc in `docs/flows/` if new user journey
- [ ] No secrets in frontend `.env`

## Release

- [ ] `npm run build` Backend + Frontend green
- [ ] Staging smoke on production env vars

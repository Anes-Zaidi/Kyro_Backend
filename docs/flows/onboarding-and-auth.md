# Onboarding and auth redirects

How new users reach `/onboarding` and how existing users stay out of it.

## Profile = onboarding complete

There is no separate `onboarding_completed` flag. Gate is:

- `GET /api/profile` → **404** → needs onboarding
- `GET /api/profile` → **200** → profile exists → app routes allowed

Frontend helper: [`WebApp/kyro/lib/auth/post-auth.ts`](../../WebApp/kyro/lib/auth/post-auth.ts) (`hasProfile`, `resolvePostAuthDestination`, `resolvePostAuthRedirect`).

## Post-auth destination

```mermaid
flowchart TD
  signup[Signup or OAuth] --> callback["/auth/callback"]
  callback --> hasProfile{Profile exists?}
  hasProfile -->|no| onboarding["/onboarding"]
  hasProfile -->|yes| nextCheck{Valid next app path?}
  nextCheck -->|yes| nextDest[Honor ?next=]
  nextCheck -->|no| today["/today?tab=brain-dump"]
  landing["/"] --> gate{Auth and no profile?}
  gate -->|yes| onboarding
  gate -->|no| stayLanding[Stay on landing]
  onboarding --> unload[Unload demo brain dump]
  unload --> noStub[Inbox goal without stub profile]
  noStub --> finish[finish creates real profile]
  finish --> welcome["/today?welcome=1"]
```

### Rules

1. **Middleware** ([`lib/supabase/middleware.ts`](../../WebApp/kyro/lib/supabase/middleware.ts)): if authenticated, no profile, and path is `/`, `/login`, `/signup`, or any `APP_PREFIXES` path → `/onboarding`.
2. **`?next=`**: only honored when pathname is an app path (`isAppPath` in [`lib/auth/routes.ts`](../../WebApp/kyro/lib/auth/routes.ts)) **and** the user already has a profile. Do not honor `?next=/` for new users.
3. **Existing users on `/onboarding`**: redirect to `/today` unless `?retest=1`.
4. **Password login** uses `resolveClientPostAuthDestination`; **OAuth** uses `resolvePostAuthRedirect` in [`app/auth/callback/route.ts`](../../WebApp/kyro/app/auth/callback/route.ts).

## Do not create a stub profile during unload

Onboarding unload calls `createBrainDump` before `finish()` writes the real profile.

Brain-dump task routing may need an Inbox goal. That must **not** call `upsertProfile` when no profile exists — otherwise middleware sees a profile and ejects `/onboarding` → `/today` (or users bounce to landing).

Use [`ensureInboxGoal`](../../Backend/src/services/db/goals.ts) / [`getOrCreateInboxGoal`](../../Backend/src/services/ai/brain-dump-router.ts): create the Inbox goal without inserting a profile row; link `inbox_goal_id` only when a profile already exists.

`finish()` in the onboarding flow still creates the real profile via profile update APIs.

## Manual checks

- New signup → `/onboarding`, complete unload without redirect to `/` or `/today`, finish → `/today?welcome=1`.
- Existing user on `/` stays on landing; `/onboarding` without `retest=1` → `/today`.
- Login with `?next=/` as a new user still goes to `/onboarding`.

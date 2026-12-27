# Research: Apartment Onboarding and Access Management

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-24

## R1. Building on the 001 foundation

- **Decision**: Add new migrations `0011` onward. Reuse `apartments`, `blocks`, `memberships`, `platform_admins`, the audit trigger, and the RLS helper functions. Change helpers only by `create or replace`.
- **Rationale**: 001 already ships these tables and says this feature must extend and not recreate them.
- **Alternatives**: A fresh schema was rejected because it would break the existing tests and data.

## R2. Suspension enforcement

- **Decision**: Update `is_apartment_admin`, `is_apartment_member`, `is_block_admin` and `is_block_member` so they join `apartments` and require `status = 'active'`. A suspended apartment's users then read and write nothing. The app calls `my_scopes()` after sign-in; if the user has only suspended memberships it shows "This apartment is suspended" and signs the user out. A user with both active and suspended memberships sees only the active ones.
- **Rationale**: Supabase Auth cannot natively block sign-in per apartment, and a JWT stays valid for up to an hour. Database enforcement gives immediate effect (Principle IV); the gate gives the user-facing sign-in block (FR-004, SC-003). Refresh tokens are revoked on suspension by a service-role call from an Edge Function path (`suspend_apartment` queues it via the audit row); if that fails, RLS alone still denies all data.
- **Alternatives**: A custom access-token hook that rejects tokens for suspended users would work but adds a hook and a per-sign-in query; kept as a later hardening step. Checking only in the client was rejected (Principle IV).

## R3. Staff invitations

- **Decision**: New table `staff_invitations` (apartment admin or block admin, by email, with apartment and optional block). The super admin invites an apartment admin; the apartment admin invites block admins. A claim RPC, called after sign-in with a verified email, creates the membership. The invitation email is sent by an Edge Function, as in 001. A block admin may also be an existing joined owner via the 001 `transfer_block_admin` flow.
- **Rationale**: Reuses a proven pattern; works for people who have no account yet; no passwords.
- **Alternatives**: Creating auth users directly from the admin UI needs the service-role key on the client, which is not allowed.

## R4. Support access and logging

- **Decision**: Table `support_access` (apartment, granting admin, `expires_at`, `revoked_at`, hours 1–72). `has_support_access(apartment_id)` is true when the caller is a platform admin and a grant has `revoked_at is null and now() < expires_at`. Expiry is therefore automatic with no cron. Financial tables in later features use this function in their super-admin SELECT policy. Because a SELECT policy cannot write a log row, super admin reads go through RPCs (`support_read_apartment`) that insert a `support_access_log` row (`use`) and then return data. Grant, revoke and expiry events are logged: grant and revoke by trigger; expiry is derived and shown in the log view from `expires_at` (no scheduled job needed).
- **Rationale**: Satisfies Principle V (database-enforced, time-limited, logged) at zero cost.
- **Alternatives**: `pg_cron` to delete grants was rejected as unnecessary and fragile on the free plan. Direct table reads by the super admin were rejected because they cannot be logged per access.

## R5. Platform overview counts

- **Decision**: `platform_overview()` is SECURITY DEFINER, returns one row of four numbers, and raises not-allowed unless `is_platform_admin()`. Active users means distinct users with an active membership in an active apartment and `auth.users.last_sign_in_at` in the last 30 days. The super admin also gets SELECT on `apartments` columns name, address, status, plan only (needed to manage them); no other tables.
- **Rationale**: Gives oversight with no resident rows (FR-006, FR-007).
- **Alternatives**: A view over all tables would expose row access; rejected.

## R6. Phone OTP behind the paid plan

- **Decision**: Phone auth is disabled in the hosted project by default. When enabled, a Send-SMS Auth hook (Edge Function) calls `phone_signin_allowed(phone)`; it returns true only if the phone matches an active owner contact or staff invitation in an active, `paid` apartment. Otherwise no SMS is sent and the caller gets the same generic error. The sign-in screen shows the phone option only when `EXPO_PUBLIC_PHONE_OTP_ENABLED` is true and, after the user enters a phone number, the request is accepted by the hook.
- **Rationale**: SMS has a per-message cost, so it cannot be part of the free core (Principle I); the hook enforces FR-014 server-side and keeps failures non-revealing (FR-015).
- **Alternatives**: Hiding the UI only was rejected. A free SMS provider does not exist at reliable quality.

## R7. Google sign-in on web first

- **Decision**: Use Supabase Auth Google provider with the OAuth redirect flow on web (`signInWithOAuth`); native later uses `expo-auth-session` with the same provider. Redirect URLs are configured in `config.jsonc` for local and in the dashboard for hosted.
- **Rationale**: Works in mobile browsers and the PWA with no native modules.
- **Alternatives**: Native Google SDK was rejected because it is native-only.

## R8. Scope switching

- **Decision**: `my_scopes()` returns the caller's active memberships joined to apartment name and block name (only active apartments). `ScopeProvider` keeps the selection in memory and AsyncStorage, clears the TanStack Query cache on switch, and the switcher renders only when there is more than one choice. A user who is an apartment admin and an owner elsewhere sees both.
- **Rationale**: Prevents stale data from the previous scope (SC-009).
- **Alternatives**: Per-scope query keys alone were rejected because cached data would still be in memory.

## R9. Stack items for later features

- **Decision**: These are project conventions, recorded here and not built in this feature: tanker delivery rows with date, count, rate and capacity; totals-based average rate, cost per KL, bill, rollover and balance in PostgreSQL functions with rounding only at the end; meter readings in whole litres; money in whole paise; Expo Linking for the UPI link; on-device PDF statements; Expo push notifications; photo compression before upload to Storage; apartment ID and block ID on every apartment-data table. Every new table in this feature already carries `apartment_id`.
- **Rationale**: Keeps this plan inside the feature spec while staying consistent with the agreed stack and the constitution.
- **Alternatives**: Planning all of them now was rejected as outside spec 002.

## R10. Free-plan operation

- **Decision**: CI runs `supabase start`, `supabase test db`, Jest, and `expo export --platform web`; deploy the export to Cloudflare Pages; the existing daily keepalive workflow pings the hosted project. Email uses the free SMTP limit already recorded in 001 R10.
- **Rationale**: Matches the existing workflows; no new paid service.

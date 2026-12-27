# Research: Flats and Settings

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-24

Each item: Decision / Rationale / Alternatives considered.

## R1. Foundation tables before Feature 1 exists

- **Decision**: This feature ships a minimal `0001_foundation` migration: `apartments` (with `plan` = free|paid), `blocks`, `memberships`, `platform_admins`, and the RLS helper functions. `support_access` is left to Feature 1 (see R17). Feature 1 later extends these tables (sign-in flows, suspension, block switching UI); it does not recreate them.
- **Rationale**: Flats, settings and RLS tests cannot exist without apartments, blocks and memberships. Owning a minimal version here keeps this feature testable on its own.
- **Alternatives**: Build Feature 1 first (blocks progress; the user chose to start here). Mock tenancy in tests only (violates Principle IX: tests must run against real policies).

## R2. Membership shape

- **Decision**: One `memberships` row per (user, scope): `apartment_id` (required), `block_id` (null for apartment admin), `flat_id` (required for owner, null otherwise), `role` in (apartment_admin, block_admin, owner), `ended_at` (null = active). Super admin lives in `platform_admins`, not in memberships.
- **Rationale**: Matches the plan input ("membership table linking users to an apartment and optionally a block"). Adding `flat_id` gives FR-017 (one account, membership per flat) and lets an owner's access end per flat (FR-016) without deleting history.
- **Alternatives**: Separate `flat_owners` table (two places to check in every policy). Deleting memberships on owner change (loses audit trail of who had access).

## R3. RLS helper functions

- **Decision**: `SECURITY DEFINER`, `STABLE`, `search_path = ''` SQL functions taking IDs and reading `auth.uid()`:
  `is_apartment_admin(apartment_id)`, `is_block_admin(block_id)` (true for that block's admin **or** its apartment's admin), `is_block_member(block_id)` (any active role in the block, including apartment admin). `is_platform_admin()` exists for Feature 1 but no policy in this feature uses it. Policies call them as `(select is_block_admin(block_id))` so Postgres caches the result per statement.
- **Rationale**: Avoids recursive RLS on `memberships`, keeps each policy one line, and follows Supabase's documented RLS performance pattern.
- **Alternatives**: Role claims in the JWT (stale until token refresh; membership changes must take effect immediately per FR-016).

## R4. Settings inheritance (apartment default → block override)

- **Decision**: `apartment_settings` has one row per apartment with NOT NULL columns and the spec defaults (tanker rate nullable). `block_settings` has one row per block with every setting column **nullable** (null = inherit). A view `effective_block_settings` (`security_invoker = true`) returns, per block, `coalesce(block value, apartment value)` plus a boolean `*_overridden` per setting.
- **Rationale**: Directly expresses FR-020/FR-022 ("overridden" vs "from apartment"); changing an apartment value automatically flows to non-overriding blocks (US4 scenario 2); removing an override is setting the column to null.
- **Alternatives**: Copy defaults into each block on creation (apartment changes would not flow down). Key/value settings table (loses column types and CHECK constraints).

## R5. Money, capacity and meter storage

- **Decision**:
  - Money as `bigint` paise (`fixed_maintenance_paise`, `tanker_rate_paise`); CHECK ≥ 0.
  - Tanker capacity as `integer` litres (`tanker_capacity_litres`, 10 KL = 10000), CHECK 1..50000. Shown in KL in the UI.
  - Meter digits `smallint` CHECK 4..8; starting reading `integer` litres CHECK `0 <= reading < 10^digits`.
- **Rationale**: Constitution VI and VII and the plan input (paise and whole litres as integers). Litres for capacity keeps all water quantities in one integer unit; KL conversion happens only in server calculations (Feature 3/4).
- **Alternatives**: `numeric(12,2)` rupees (valid but the plan input asks for paise). Capacity in `numeric` KL (mixes units).

## R6. Rupee input without client-side arithmetic

- **Decision**: Forms send money as a decimal **string** (e.g. `"1000.50"`) to RPC parameters typed `numeric`; the database converts with `round(value * 100)::bigint` after checking at most 2 decimal places. Reads return paise; the client only formats paise for display (`₹1,000.50`) with integer division and string formatting, never computing amounts. Zod validates the string format (`^\d{1,7}(\.\d{1,2})?$`) for instant feedback.
- **Rationale**: JSON numbers are binary floats; strings cast to `numeric` exactly. Keeps Principle VI (calculations on server).
- **Alternatives**: Client multiplies by 100 (float error, violates VI).

## R7. Writes via RPC, reads via tables and views

- **Decision**: Multi-row writes go through `SECURITY INVOKER` RPCs so RLS still applies and each runs in one transaction: `create_flat`, `update_flat`, `set_flat_active`, `delete_flat`, `update_flat_meter`, `set_apartment_settings`, `set_block_settings`. Reads use tables/views directly through PostgREST with RLS.
- **Rationale**: Creating a flat writes `flats` + `flat_owner_contacts` + `meters` atomically; invoker security means the RPC cannot bypass tenancy rules.
- **Alternatives**: Three client inserts (partial failure leaves a flat without a meter). Definer RPCs (would need to re-implement every RLS check by hand).

## R8. Owner contact privacy (FR-004)

- **Decision**: Email and mobile live in a separate table `flat_owner_contacts` whose RLS allows SELECT only to `is_block_admin(block_id)`. `flats` (readable by all block members) holds flat number, owner display name and status — no contact fields.
- **Rationale**: Row-level policies cannot hide individual columns per role; a separate table makes privacy a database guarantee and is trivially testable (owner selecting contacts returns 0 rows).
- **Alternatives**: Column-level GRANTs (apply to the `authenticated` role, which admins and owners share). A filtered view (the base table would still need a readable path).

## R9. Owner invitations and claiming

- **Decision**:
  - `owner_invitations` row per invite: `flat_id`, `email` (lowercased), `status` (pending|accepted|cancelled|expired), `expires_at = now() + 7 days`, `invited_by`.
  - A Supabase **Edge Function** `send-owner-invite` (free plan) is called with the admin's JWT. It reads the flat through RLS as the caller (so only that block's admins succeed), creates/refreshes the invitation row, then with the service-role key calls `auth.admin.inviteUserByEmail` (new email) or sends a magic link (email already registered).
  - On every sign-in the app calls RPC `claim_owner_invitations()` (`SECURITY DEFINER`): for pending, unexpired invitations whose email equals the caller's **verified** auth email, it creates owner memberships and marks them accepted. Idempotent. Works for magic link and Google sign-in alike.
  - Invitation status shown to admins: "not invited" (no row), "invited" (pending, not expired), "joined" (active owner membership exists); expired is shown as "invite expired — resend".
- **Rationale**: Sending auth email needs the service-role key, which must never ship to clients (Platform constraints). Claiming by verified email lets an existing user (FR-017, US2 scenario 3) or a Google user join without special links. The auth email link expires within 24 h, but the invitation stays claimable for 7 days just by signing in with that email.
- **Alternatives**: Database trigger on `auth.users` insert (misses already-registered users). Client-side `signInWithOtp` to the owner's email (works, but cannot distinguish new vs existing users or enforce admin rights before sending).

## R10. Email delivery on the free plan

- **Decision**: Configure Supabase Auth with **custom SMTP** from a free transactional provider: **Brevo** (free tier ~300 emails/day) as primary; Resend free tier (~100/day, 3,000/month) as the alternative. Verify current limits at setup.
- **Rationale**: Supabase's built-in email service is for development only: it is heavily rate-limited (a few emails per hour) and only sends to the project's team members, so it cannot deliver invitations or magic links to owners. Free SMTP keeps Principle I (zero cost).
- **Alternatives**: Built-in SMTP (unusable in production). Paid providers (violate Principle I).

## R11. Owner replacement (FR-016)

- **Decision** (confirmed by the user, 2026-12-24): Changing the owner **email or mobile number** on a flat is treated as an owner replacement: in the same transaction (`update_flat`) pending invitations for the flat are cancelled and active owner memberships for the flat get `ended_at = now()`. "Changed" means an existing value replaced by a different normalised value, or cleared; going from empty to a value is not a replacement. Editing only the name is a correction and changes no access. The UI warns before saving a replacement on a joined flat.
- **Rationale**: Email and mobile identify the person; a new contact means a new owner. One rule covers "wrong contact" and "flat sold" and closes the gap where a sold flat's old owner kept access. Fixing a typo in a joined owner's contact means re-inviting them, which the warning explains.
- **Alternatives**: A separate "Replace owner" flow (an extra screen; Principle II prefers fewer steps — can be added later).

## R21. Block admin handover (US6, FR-030–FR-033; confirmed by the user, 2026-12-24)

- **Decision**:
  - A partial unique index on `memberships (block_id) where role = 'block_admin' and ended_at is null` allows one active block admin per block.
  - `transfer_block_admin(p_flat_id)` is `SECURITY DEFINER` (owners can't write memberships, so it needs elevated rights) with an explicit check that the caller passes `is_block_admin(block_id)` (block admin or apartment admin). The flat must have exactly one active owner membership. In one transaction it ends the current `block_admin` membership, inserts a new one for that owner, and clears any `flats.admin_transfer_pending` in the block. The old admin's owner memberships are untouched.
  - The replacement logic in `update_flat` (R11) also ends the `block_admin` membership of any replaced owner who is the block's admin, and sets `flats.admin_transfer_pending = true` on that flat.
  - `claim_owner_invitations()`: when the claimed flat has `admin_transfer_pending` and the block has no active block admin, it also grants `block_admin` and clears the flag.
  - Apartment admin memberships are never touched.
- **Rationale**: Handover by choosing a flat rather than a user keeps the admin screen simple (Principle II) and guarantees that the new admin is a joined owner of the block. Ending the admin role at the moment the flat changes hands stops a person who has moved out from keeping control. The apartment admin still covers the block in the meantime.
- **Alternatives**: Keep the old admin until the new owner joins (a former resident keeps control). Several block admins per block (the user chose a single admin). Handover by typing an email (more steps, could pick someone outside the block).

## R12. Flat number uniqueness and validation

- **Decision**: Store `flat_number` trimmed; unique index on `(block_id, lower(btrim(flat_number)))`. Mobile numbers normalised by a DB function to `+91` + 10 digits (accepts `+91`, `0` or no prefix, ignores spaces/hyphens; first digit 6–9); CHECK constraint on the stored form. Email lowercased, CHECK basic format. Zod mirrors these rules for instant form feedback; the database is the authority.
- **Rationale**: FR-006, FR-007; uniqueness enforced even under concurrent inserts.
- **Alternatives**: App-only checks (race conditions; bypassable).

## R13. Free-plan 30-flat limit (FR-011)

- **Decision**: `BEFORE INSERT` trigger on `flats`: lock the apartment row (`SELECT … FOR UPDATE`) so concurrent inserts are counted one at a time; then, if the apartment's `plan = 'free'` and it already has 30 flats (any status), raise an error with SQLSTATE `P0001` and message code `FREE_PLAN_FLAT_LIMIT`; the app maps it to a friendly "what paid adds" message.
- **Rationale**: Enforced in the database, cannot be bypassed by a direct API call.
- **Alternatives**: UI check only (bypassable).

## R14. Locking meter details and deleting flats with history

- **Decision**: `meters.locked_at` (null until the first monthly reading). A trigger rejects changes to `digits` or `starting_reading` when `locked_at` is not null (FR-027). Feature 4 sets `locked_at` when the first reading is saved and owns meter replacement. Deleting a flat (FR-009) relies on `ON DELETE RESTRICT` foreign keys from history tables added by later features; `delete_flat` also refuses if `meters.locked_at` is set.
- **Rationale**: This feature does not know about readings yet; one column gives later features a clean hook.
- **Alternatives**: Check for rows in a readings table that does not exist yet.

## R15. Settings changes never touch closed months (FR-024)

- **Decision**: Settings are read at the time a bill or tanker entry is created, and those features store the values they used (snapshot). This feature only updates current settings rows; no settings change updates other tables.
- **Rationale**: Principle VIII; history stays correct without month-aware settings.
- **Alternatives**: Effective-dated settings history (more complex; not needed when consumers snapshot).

## R16. Audit trail (FR-029)

- **Decision**: One generic `audit_log` table (`apartment_id`, `block_id`, `table_name`, `row_id`, `action`, `actor_id`, `old_values jsonb`, `new_values jsonb`, `created_at`) filled by one `SECURITY DEFINER` trigger function attached to `apartment_settings`, `block_settings`, `flats`, `flat_owner_contacts`, `meters`, `owner_invitations`, `memberships`. `authenticated` has no INSERT/UPDATE/DELETE grant on `audit_log`; SELECT allowed to admins of that apartment/block.
- **Rationale**: Principle VIII; one mechanism for every feature.
- **Alternatives**: App-written audit rows (can be skipped or forged).

## R17. Super admin access

- **Decision** (revised after `/speckit-analyze` finding D1): In this feature the super admin has **no** read or write policy on any table, with or without support access. `support_access` and `has_support_access()` aren't created here. Feature 1 adds them together with super-admin read access through `SECURITY DEFINER` lookup functions that write an access-log row on every call, and its tests cover without/with/after support access. Owner contacts stay unreadable by the super admin in Feature 1 too.
- **Rationale**: Principle V requires every access under a grant to be logged. Postgres can't log plain SELECTs through RLS or triggers, so granting read policies here would allow unlogged access. Denying everything until logging exists keeps this feature compliant and loses nothing (the super admin has no support task in this feature).
- **Alternatives**: Read policies now and logging later (violates Principle V in the meantime). Logging via `pgaudit` (not configurable per role on Supabase Free and doesn't record what the app needs).

## R18. Testing approach

- **Decision**:
  - **Database**: pgTAP tests in `supabase/tests/*.test.sql`, run with `supabase test db` against the real migrations. A helper sets `request.jwt.claims` / role to impersonate each persona.
  - **Unit**: Jest (`jest-expo` preset) for Zod schemas, error-code mapping and display formatters.
  - **Component**: React Native Testing Library for the flat form, flat list and settings screen.
  - **CI**: GitHub Actions on `ubuntu-latest` (Docker available): `supabase start` → `supabase test db` → `jest`. A separate scheduled workflow pings the hosted project daily.
- **Rationale**: Principle IX requires access tests against real policies; this is the Supabase-native way.
- **Alternatives**: Testing RLS through the JS client only (slower, harder to cover every persona).

## R19. Web-first release (PWA on Cloudflare Pages)

- **Decision**: Expo Router with `web.output: "single"` (SPA), `npx expo export -p web` → `dist/`. Add a web app manifest and icons; generate a service worker that caches only the app shell (Workbox `generateSW` after export) — data is never cached offline. Deploy `dist/` to Cloudflare Pages (free); SPA fallback via `_redirects` (`/* /index.html 200`). Only libraries with web support are used in this feature (Paper, Router, Query, RHF, Zod, supabase-js with `AsyncStorage` web shim).
- **Rationale**: Plan input: web first, no native-only features.
- **Alternatives**: `output: "static"` (pre-rendering adds no value behind sign-in).

## R20. Auth configuration needed by this feature

- **Decision**: Supabase Auth redirect URLs include the Cloudflare Pages domain and `localhost:8081`; magic link + Google enabled; phone provider disabled until paid plans (Feature 9). Session persisted so owners rarely need a new magic link (reduces email volume, see R10).
- **Rationale**: Invitations depend on sign-in working on the web build.

---

description: "Task list for Flats and Settings"
---

# Tasks: Flats and Settings

**Input**: Design documents from `/specs/001-flats-and-settings/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required. Constitution Principle IX (non-negotiable) says every feature ships with tests, including database access-isolation tests run against the real policies. Within each story, write the tests first and confirm they fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on its own.

**Field citations**: `data-model.md → Entity.field` points to the canonical constraint. Tasks restate a rule only when they add to or narrow it.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story from spec.md (US1–US6)

## Path Conventions

A single Expo project at the repo root (`app/` routes, `src/` feature code, `__tests__/` Jest tests) plus `supabase/` (migrations, Edge Function, pgTAP tests), as in plan.md. Migrations are split by story (`0004`–`0008`) so each story ships its own schema change. This refines the four files listed in the plan.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization

- [X] T001 Initialize an Expo TypeScript app with Expo Router at the repo root: `package.json`, `app.json` (name "Nivas", `scheme`, `web.bundler: "metro"`, `web.output: "single"`), `tsconfig.json` (strict, `@/*` → `src/*`)
- [X] T002 Add dependencies to `package.json`: react-native-paper, react-native-safe-area-context, react-native-vector-icons, @tanstack/react-query, react-hook-form, @hookform/resolvers, zod, @supabase/supabase-js, @react-native-async-storage/async-storage, react-native-url-polyfill; dev: jest-expo, @testing-library/react-native, eslint-config-expo, prettier, supabase (CLI)
- [X] T003 [P] Configure ESLint and Prettier in `eslint.config.js` and `.prettierrc`; add `lint`, `format`, `test`, `db:test`, `build:web` scripts in `package.json`
- [X] T004 [P] Configure Jest (`jest-expo` preset, RNTL matchers, `@/` alias) in `jest.config.js` and `jest.setup.ts`
- [X] T005 Run `supabase init` and edit `supabase/config.jsonc` (Supabase CLI 3.x replaced config.toml): email magic link and Google enabled, phone disabled, `site_url`/`additional_redirect_urls` include `http://localhost:8081`, Inbucket enabled (research R20)
- [X] T006 [P] Create `.env.example` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) and `supabase/functions/.env.example` (`SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, SMTP vars); add `.env*.local`, `supabase/.temp`, `dist/` to `.gitignore`
- [X] T007 [P] Add PWA assets: `public/manifest.json` (name, short_name, theme colour, `display: standalone`, icons), icons in `public/icons/`, and `public/_redirects` containing `/* /index.html 200` (research R19)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Tenancy, access helpers, audit, settings tables and the app shell that every story needs

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Database

- [X] T008 Create `supabase/migrations/0001_foundation.sql` with tables `apartments`, `blocks`, `platform_admins`, `memberships`, their CHECKs and indexes per `data-model.md → apartments.name`, `apartments.plan`, `apartments.status`, `blocks.name`, `blocks.apartment_id`, `platform_admins.user_id`, `memberships.user_id`, `memberships.apartment_id`, `memberships.role`, `memberships.block_id`, `memberships.flat_id`, `memberships.ended_at` (research R1, R2). Don't create `support_access` (Feature 1, research R17). Add `unique (apartment_id, id)` on `blocks` for composite FKs. Defer the `memberships.flat_id` FK to T027 (flats doesn't exist yet).
- [X] T009 In `supabase/migrations/0001_foundation.sql`, add RLS helper functions `is_apartment_admin(uuid)`, `is_block_admin(uuid)`, `is_block_member(uuid)` and `is_platform_admin()` (not used by any policy in this feature): `SECURITY DEFINER`, `STABLE`, `set search_path = ''`, active memberships only (`ended_at is null`). Enable RLS and add read policies: members read their apartments/blocks; users read their own memberships; admins read memberships in their apartment/block (research R3, R17)
- [X] T010 Create `supabase/migrations/0002_audit.sql`: table `audit_log` per `data-model.md → audit_log.action`, `audit_log.old_values`, `audit_log.new_values`; `SECURITY DEFINER` trigger function `audit_row_change()` recording `auth.uid()`, the changed columns only on update, and `apartment_id`/`block_id` from the row; RLS select for `is_apartment_admin`/`is_block_admin`; `revoke insert, update, delete` from `anon, authenticated`; attach to `apartments`, `blocks` and `memberships` (for `apartments` the trigger uses the row's `id` as `apartment_id`) (research R16, Principle VIII)
- [X] T011 Create `supabase/migrations/0003_settings.sql`: tables `apartment_settings` and `block_settings` per `data-model.md → apartment_settings.fixed_maintenance_paise`, `apartment_settings.tanker_capacity_litres`, `apartment_settings.tanker_rate_paise`, `apartment_settings.meter_digits`, `apartment_settings.billing_day`, and per `data-model.md → block_settings.fixed_maintenance_paise`, `block_settings.tanker_capacity_litres`, `block_settings.tanker_rate_paise`, `block_settings.meter_digits`, `block_settings.billing_day`; `AFTER INSERT` triggers that create the settings row for each new apartment/block; view `effective_block_settings` with `security_invoker = true` and `*_overridden` flags; RLS **read** policies only, for block members (no super admin access, research R17); attach `audit_row_change()` (research R4, R5, R15)
- [X] T012 [P] Create pgTAP helpers `tests.create_user(email)`, `tests.authenticate_as(email)`, `tests.clear_authentication()`, `tests.make_membership(...)` in `supabase/tests/00000_test_helpers.test.sql` (runs first, not rolled back) (research R18)
- [X] T013 [P] Create `supabase/seed.sql` with the personas and data from `quickstart.md` (Apartment X free with blocks A and B, Apartment Y with block Main, `aa.x`, `ba.a`, `ba.b`, `aa.y`, `super` users and memberships). Seed flats only in a section guarded by `to_regclass('public.flats') is not null`, including flat A-103 owned by `ba.a` for the handover scenarios (quickstart #18)
- [X] T014 Write pgTAP `supabase/tests/01_foundation.test.sql`: helper functions return correct booleans per persona and ignore ended memberships; cross-apartment and cross-block reads of `apartments`, `blocks`, `memberships` and `effective_block_settings` return 0 rows; new apartment/block get settings rows with spec defaults (FR-018); `effective_block_settings` coalesces correctly; no app role can insert, update or delete `audit_log`; the super admin reads 0 rows from every foundation and settings table; inserts and updates on `apartments`, `blocks` and `memberships` write audit rows

### App shell

- [X] T015 [P] Create the Supabase client (anon key, AsyncStorage session, `detectSessionInUrl` on web, URL polyfill) in `src/lib/supabase.ts`
- [X] T016 [P] Implement the DB error code → plain-language message map from `contracts/database-api.md#error-codes` (including `42501`) in `src/lib/errors.ts`, with unit tests in `__tests__/lib/errors.test.ts`
- [X] T017 [P] Implement display-only formatters `formatPaise(paise)` → `₹1,000.50` (integer division, no float maths), `formatKl(litres)` and `padReading(litres, digits)` in `src/lib/format.ts`, with unit tests in `__tests__/lib/format.test.ts` (research R6)
- [X] T018 [P] Create the MD3 light and dark themes with one primary colour and a larger base font in `src/theme/index.ts`
- [X] T019 [P] Create shared components with tap targets of at least 48 dp: `src/components/BigButton.tsx`, `src/components/FormField.tsx` (RHF-connected TextInput with error text), `src/components/StatusChip.tsx`
- [X] T020 Create the root layout with PaperProvider (system light/dark), QueryClientProvider and an auth gate redirecting to sign-in in `app/_layout.tsx`, and a temporary magic-link + Google sign-in screen in `app/(auth)/sign-in.tsx` (a placeholder; Feature 1 replaces it)
- [X] T021 Implement `useMyMemberships()` and a `ScopeProvider` (selected apartment/block, persisted; block admins and owners pick from their memberships' blocks, apartment admins from every block of their apartment) in `src/features/scope/api.ts` and `src/features/scope/ScopeProvider.tsx`; create `app/(app)/_layout.tsx` that wraps routes in `ScopeProvider` and redirects to `blocks/[blockId]/flats` for the selected block
- [X] T022 Create the CI workflow `.github/workflows/ci.yml`: checkout → Node setup → `npm ci` → `supabase start` → `supabase test db` → `npm run lint` → `npm test` → `npx expo export -p web`

**Checkpoint**: Foundation ready. `supabase test db` and `npm test` pass and the app signs in to an empty block.

---

## Phase 3: User Story 1 - Block admin adds flats and owners (Priority: P1) 🎯 MVP

**Goal**: Admins add, list, edit, deactivate and delete flats with owner and meter details; owner contacts stay private to admins.

**Independent Test**: As `ba.a`, add flats A-101 and A-102 and see them listed; `ba.b`, `aa.y` and owners cannot change them, and owners never see emails or mobiles (spec US1 scenarios 1–6; quickstart #7–9, #14–16).

### Tests for User Story 1 ⚠️ write first, must fail

- [X] T023 [P] [US1] pgTAP access tests in `supabase/tests/10_flats_rls.test.sql` covering every ❌ for `flats`, `flat_owner_contacts`, `meters` and `flat_admin_list` in `contracts/access-matrix.md`: Block A admin vs Block B, Apartment X admin vs Y, owner insert/update/delete, owner select on contacts and `flat_admin_list` = 0 rows, super admin reads 0 rows from `flats`, `meters`, `flat_owner_contacts` and `flat_admin_list` and can't write them
- [X] T024 [P] [US1] pgTAP RPC/constraint tests in `supabase/tests/11_flats_rpc.test.sql`: `create_flat` writes flat, contact and meter atomically (rollback on a meter error); `FLAT_NUMBER_EXISTS` for `" a-101 "` vs `A-101` in the same block but allowed in another block; `INVALID_EMAIL`; mobile variants `+91 98765 43210`, `09876543210`, `9876543210` all stored as `+919876543210`, and `INVALID_MOBILE` for `12345`; `READING_TOO_LARGE` for 123456 with 5 digits; null digits → block's effective `meter_digits`; `FREE_PLAN_FLAT_LIMIT` on the 31st flat; `set_flat_active`; `delete_flat` succeeds without history and fails with `FLAT_HAS_HISTORY` when `meters.locked_at` is set; `update_flat` writes an audit row with old/new values
- [X] T025 [P] [US1] Unit tests for the flat Zod schema (required fields, email, mobile normalisation, reading ≤ 10^digits − 1) in `__tests__/features/flats/schemas.test.ts`
- [X] T026 [P] [US1] Component tests in `__tests__/features/flats/FlatForm.test.tsx` and `__tests__/features/flats/FlatList.test.tsx`: validation messages, digits pre-filled, server error mapped to a message, owner role sees no Add button and no contact fields

### Implementation for User Story 1

- [X] T027 [US1] Create `supabase/migrations/0004_flats.sql` with tables `flats`, `flat_owner_contacts`, `meters` per `data-model.md → flats.apartment_id`, `flats.block_id`, `flat_owner_contacts.flat_id`, `flats.flat_number`, `flats.owner_name`, `flats.is_active`, `flat_owner_contacts.email`, `flat_owner_contacts.mobile`, `meters.flat_id`, `meters.digits`, `meters.starting_reading`, `meters.locked_at`, `meters.replaced_at`; composite FKs `(apartment_id, block_id)` → `blocks`; unique index `(block_id, lower(btrim(flat_number)))`; `unique (block_id, id)` on `flats` (needed by the memberships FK); partial unique on `meters(flat_id) where replaced_at is null`; add the deferred FK `memberships(block_id, flat_id)` → `flats` (research R12)
- [X] T028 [US1] In `supabase/migrations/0004_flats.sql`, add RLS: `flats` and `meters` read for `is_block_member` only (no super admin policy), writes for `is_block_admin`; `flat_owner_contacts` read and write for `is_block_admin` only. Attach `audit_row_change()` to all three tables (research R8, R16, R17)
- [X] T029 [US1] In `supabase/migrations/0004_flats.sql`, add `normalize_mobile(text)`, a `BEFORE INSERT` free-plan limit trigger on `flats` using `data-model.md → apartments.plan` that locks the apartment row (`SELECT … FOR UPDATE`) before counting (raises `FREE_PLAN_FLAT_LIMIT`) and the view `flat_admin_list` (`security_invoker`, inner join to `flat_owner_contacts` so non-admins get 0 rows) (research R12, R13)
- [X] T030 [US1] In `supabase/migrations/0004_flats.sql`, add the `SECURITY INVOKER` RPCs `create_flat`, `update_flat` (fields only; the email-change effects come in US2), `set_flat_active` and `delete_flat` (refuses when `meters.locked_at` is set), raising the error codes in `contracts/database-api.md` (research R7, R14)
- [X] T031 [P] [US1] Create Zod schemas mirroring `data-model.md → flats.flat_number`, `flats.owner_name`, `flat_owner_contacts.email`, `flat_owner_contacts.mobile`, `meters.digits`, `meters.starting_reading` in `src/features/flats/schemas.ts`. Narrowing: the reading input keeps leading zeros as typed and is parsed to an integer only on submit
- [X] T032 [US1] Implement TanStack Query hooks `useFlats(blockId)`, `useFlatAdminList(blockId)`, `useFlat(flatId)`, `useCreateFlat`, `useUpdateFlat`, `useSetFlatActive`, `useDeleteFlat` (RPC calls, cache invalidation, errors via `src/lib/errors.ts`) in `src/features/flats/api.ts`
- [X] T033 [P] [US1] Create `src/features/flats/components/FlatForm.tsx` (RHF + Zod; flat number, owner name, email, mobile, meter digits pre-filled from `effective_block_settings`, starting reading) and `src/features/flats/components/FlatListItem.tsx` (flat number, owner name, Inactive chip)
- [X] T034 [US1] Build the flat list screen `app/(app)/blocks/[blockId]/flats/index.tsx`: sorted by flat number (FR-010); admins use `useFlatAdminList` and see an "Add flat" FAB; owners use `useFlats` with no contact info and no actions
- [X] T035 [US1] Build the add-flat screen `app/(app)/blocks/[blockId]/flats/new.tsx` using `FlatForm`, with a "Save" action that returns to the list
- [X] T036 [US1] Build the flat details screen `app/(app)/blocks/[blockId]/flats/[flatId].tsx`: edit owner fields, Deactivate/Reactivate, Delete with confirmation (hidden when `FLAT_HAS_HISTORY` applies), meter shown read-only with `padReading`

**Checkpoint**: US1 works on its own. Flats can be added and managed, and the access tests pass.

---

## Phase 4: User Story 2 - Invite owners to the app (Priority: P1)

**Goal**: Admins invite owners by email; owners join by signing in with that email, see their block read-only, and can switch between flats.

**Independent Test**: Invite A-101's owner, sign in from the Inbucket email, land in Block A as owner; change the email and the old owner loses access (spec US2 scenarios 1–6; quickstart #10–13).

### Tests for User Story 2 ⚠️ write first, must fail

- [X] T037 [P] [US2] pgTAP tests in `supabase/tests/20_invitations.test.sql`: `owner_invitations` admin-only read/write (owner, other block, other apartment refused); one pending invitation per flat; `claim_owner_invitations()` accepts a pending, unexpired invitation matching the caller's verified email, creates an owner membership, is idempotent, marks expired invitations `expired` without joining, and joins flats in two apartments for the same email; `update_flat` with a new email **or a new mobile** (or either cleared) cancels pending invitations and ends active owner memberships, and the ended owner reads 0 rows from `flats`; adding an email or mobile where none existed, and a name-only edit, leave access unchanged; `flat_admin_list.invitation_status` derives `not invited`/`invited`/`joined`/`invite expired`
- [X] T038 [P] [US2] Jest tests (Deno is not installed; the handler is pure TS) for the invite handler with mocked clients in `__tests__/functions/sendOwnerInvite.test.ts`: 403 `NOT_ALLOWED`, 422 `NO_EMAIL`, 429 `TOO_SOON`, 200 new user (`inviteUserByEmail`), 200 existing user (magic link), 502 `EMAIL_FAILED` keeps the invitation row
- [X] T039 [P] [US2] Component tests in `__tests__/features/invitations/InviteButton.test.tsx`: disabled with a hint when there's no email, label "Resend" when invited/expired, status chip text per status; the owner-replacement warning dialog appears only for joined flats and only when the email or mobile changes (not for a name-only edit)

### Implementation for User Story 2

- [X] T040 [US2] Create `supabase/migrations/0005_invitations.sql`: table `owner_invitations` per `data-model.md → owner_invitations.flat_id`, `owner_invitations.invited_by`, `owner_invitations.email`, `owner_invitations.status`, `owner_invitations.sent_at`, `owner_invitations.expires_at`, `owner_invitations.accepted_by`, `owner_invitations.accepted_at`; partial unique on `(flat_id) where status = 'pending'`; RLS for `is_block_admin`; attach `audit_row_change()`
- [X] T041 [US2] In `supabase/migrations/0005_invitations.sql`, add `claim_owner_invitations()` (`SECURITY DEFINER`, `search_path = ''`, matches the confirmed email from `auth.users`, creates `memberships` rows with `role = 'owner'` per `data-model.md → memberships.role`, `memberships.flat_id`); `create or replace` `update_flat` with the owner-replacement effects (research R11); `create or replace` `flat_admin_list` adding the derived `invitation_status`
- [X] T042 [US2] Implement the Edge Function in `supabase/functions/send-owner-invite/handler.ts` (pure logic with injected clients) and `supabase/functions/send-owner-invite/index.ts` (Deno entry: CORS, caller-JWT client, service-role client, `APP_URL`) per `contracts/edge-function-send-owner-invite.md`
- [X] T043 [P] [US2] Configure custom SMTP (Brevo; Resend as fallback) in `supabase/config.jsonc` `auth.email.smtp` using env vars, and add plain-language email templates `supabase/templates/invite.html` and `supabase/templates/magic_link.html` (flat number, "sign in with this email within 7 days") (research R10)
- [X] T044 [US2] Implement `useSendInvite()` (calls `supabase.functions.invoke('send-owner-invite')`, maps error codes) and `claimInvitations()` in `src/features/invitations/api.ts`
- [X] T045 [US2] Call `claimInvitations()` after every sign-in and session restore, then invalidate `useMyMemberships`, in `app/(app)/_layout.tsx`
- [X] T046 [P] [US2] Create `src/features/invitations/components/InviteButton.tsx` and an invitation status chip using `src/components/StatusChip.tsx`
- [X] T047 [US2] Wire invitations into the screens: status chips in `app/(app)/blocks/[blockId]/flats/index.tsx`; a "Save & invite" action in `app/(app)/blocks/[blockId]/flats/new.tsx`; Invite/Resend plus the owner-replacement warning dialog before changing the email or mobile of a joined flat in `app/(app)/blocks/[blockId]/flats/[flatId].tsx`
- [X] T048 [US2] Create `src/components/ScopeSwitcher.tsx` (lists every apartment/block/flat membership, large tap targets) and show it in the header of `app/(app)/_layout.tsx` when the user has more than one membership (FR-017)

**Checkpoint**: US1 + US2 work. Owners can join, see their block read-only, and lose access when replaced.

---

## Phase 5: User Story 3 - Apartment admin sets apartment-wide default settings (Priority: P2)

**Goal**: The apartment admin views and changes apartment defaults with exact rupee and KL conversion on the server.

**Independent Test**: As `aa.x`, see the defaults, change fixed maintenance and tanker rate, and every non-overriding block shows the new values; block admins and owners cannot change them (spec US3 scenarios 1–5; quickstart #1, #2, #6).

### Tests for User Story 3 ⚠️ write first, must fail

- [X] T049 [P] [US3] pgTAP tests in `supabase/tests/30_apartment_settings.test.sql`: only the apartment admin can call `set_apartment_settings` (block admin, owner and another apartment's admin get `42501`); `'1000.50'` → 100050 paise and `'0.1'` → 10 paise exactly; `'10.005'` and negative amounts → `INVALID_SETTING`; `'10'` KL → 10000 litres and `'10.0005'` KL → `INVALID_SETTING`; capacity 0 and 51 KL, digits 3 and 9, billing day 0 and 29 → `INVALID_SETTING`; null tanker rate stays "not set"; an audit row has old and new values; a non-overriding block's effective values update
- [X] T050 [P] [US3] Unit tests for the settings Zod schemas (rupee string format, ranges, KL) in `__tests__/features/settings/schemas.test.ts`
- [X] T051 [P] [US3] Component test for the apartment settings screen in `__tests__/features/settings/ApartmentSettings.test.tsx`: defaults shown, tanker rate "Not set", range error messages, save calls the mutation with string amounts

### Implementation for User Story 3

- [X] T052 [US3] Create `supabase/migrations/0006_apartment_settings_write.sql`: an UPDATE policy on `apartment_settings` for `is_apartment_admin`, and the `SECURITY INVOKER` RPC `set_apartment_settings` that converts `numeric` rupees to paise and KL to litres, checks at most 2 decimals for rupees and at most 3 for KL, and raises `INVALID_SETTING` per `data-model.md → apartment_settings.fixed_maintenance_paise`, `apartment_settings.tanker_capacity_litres`, `apartment_settings.tanker_rate_paise`, `apartment_settings.meter_digits`, `apartment_settings.billing_day` (research R6)
- [X] T053 [P] [US3] Create Zod schemas (shared with US4) mirroring `data-model.md → apartment_settings.fixed_maintenance_paise`, `apartment_settings.tanker_capacity_litres`, `apartment_settings.tanker_rate_paise`, `apartment_settings.meter_digits`, `apartment_settings.billing_day` in `src/features/settings/schemas.ts`. Narrowing: money fields are strings matching `^\d+(\.\d{1,2})?$`, and capacity is entered in KL as a string matching `^\d+(\.\d{1,3})?$`
- [X] T054 [US3] Implement `useApartmentSettings(apartmentId)` and `useSetApartmentSettings()` (amounts sent as strings, never multiplied on the client) in `src/features/settings/api.ts`
- [X] T055 [P] [US3] Create the reusable settings fields component (₹ prefix, KL suffix, numeric keyboards) in `src/features/settings/components/SettingsFields.tsx`
- [X] T056 [US3] Build the apartment settings screen in `app/(app)/apartment/settings.tsx`, visible only to apartment admins, with a link to it in `app/(app)/_layout.tsx`

**Checkpoint**: US3 works on its own.

---

## Phase 6: User Story 4 - Block overrides apartment defaults (Priority: P2)

**Goal**: Each block can override any setting, see what's inherited vs overridden, and go back to the apartment value.

**Independent Test**: Override Block A's fixed maintenance; A shows "Overridden" and B "From apartment"; remove the override and A follows the apartment again (spec US4 scenarios 1–5; quickstart #3–5).

### Tests for User Story 4 ⚠️ write first, must fail

- [X] T057 [P] [US4] pgTAP tests in `supabase/tests/40_block_settings.test.sql`: the block admin of A and the apartment admin can call `set_block_settings` for A; the block admin of A gets `42501` on B; owners can't write but can read `effective_block_settings`; an override wins over later apartment changes (US4 scenario 2); a null parameter removes the override; validation as in T049; an audit row is written
- [X] T058 [P] [US4] Component test for the block settings screen in `__tests__/features/settings/BlockSettings.test.tsx`: "From apartment"/"Overridden" chips, the "Use apartment value" action, and owners see only fixed maintenance and billing day, read-only

### Implementation for User Story 4

- [X] T059 [US4] Create `supabase/migrations/0007_block_settings_write.sql`: an UPDATE policy on `block_settings` for `is_block_admin` (block admin or apartment admin, per FR-021) and the `SECURITY INVOKER` RPC `set_block_settings` (null = inherit) with the same conversion and validation per `data-model.md → block_settings.fixed_maintenance_paise`, `block_settings.tanker_capacity_litres`, `block_settings.tanker_rate_paise`, `block_settings.meter_digits`, `block_settings.billing_day`
- [X] T060 [US4] Add `useEffectiveBlockSettings(blockId)` and `useSetBlockSettings()` to `src/features/settings/api.ts`
- [X] T061 [P] [US4] Create `src/features/settings/components/BlockSettingRow.tsx` (effective value, source chip, edit, "Use apartment value")
- [X] T062 [US4] Build the block settings screen `app/(app)/blocks/[blockId]/settings.tsx`: admins edit with `BlockSettingRow`; owners see fixed maintenance and billing day read-only

**Checkpoint**: US1–US4 work independently.

---

## Phase 7: User Story 5 - Per-flat meter settings (Priority: P3)

**Goal**: Admins correct a flat's meter digits and starting reading until the first reading is recorded; after that the meter is locked.

**Independent Test**: Change A-102 to a 6-digit meter with reading 123456; once `locked_at` is set, edits are refused with the replacement message; changing the block's meter digits doesn't change existing flats (spec US5 scenarios 1–5).

### Tests for User Story 5 ⚠️ write first, must fail

- [X] T063 [P] [US5] pgTAP tests in `supabase/tests/50_meters.test.sql`: `update_flat_meter` accepts 123456 with 6 digits and rejects it with 5 (`READING_TOO_LARGE`); a direct UPDATE of `digits`/`starting_reading` on a locked meter is rejected (`METER_LOCKED`) even by an admin; changing `block_settings.meter_digits` leaves existing `meters.digits` unchanged (FR-028); owners and other blocks can't call `update_flat_meter`
- [X] T064 [P] [US5] Component test for the meter section in `__tests__/features/flats/MeterSection.test.tsx`: editable when unlocked, disabled with the "record a meter replacement" explanation when locked, padded reading display

### Implementation for User Story 5

- [X] T065 [US5] Create `supabase/migrations/0008_meters.sql`: a `BEFORE UPDATE` trigger on `meters` that rejects changes to `digits`/`starting_reading` when `locked_at` is set, per `data-model.md → meters.locked_at`, `meters.digits`, `meters.starting_reading`, and the `SECURITY INVOKER` RPC `update_flat_meter` (research R14)
- [X] T066 [US5] Add `useUpdateFlatMeter()` to `src/features/flats/api.ts`
- [X] T067 [P] [US5] Create `src/features/flats/components/MeterSection.tsx` (digits + reading fields with a digit-dependent maximum, locked state)
- [X] T068 [US5] Replace the read-only meter display in `app/(app)/blocks/[blockId]/flats/[flatId].tsx` with `MeterSection`

**Checkpoint**: US1–US5 work independently.

---

## Phase 8: User Story 6 - Block admin handover (Priority: P2)

**Goal**: The block admin role can be handed to a joined owner (the old admin goes back to being an owner). If the admin's own flat changes hands, the admin role moves to that flat's new owner when they join.

**Independent Test**: As `aa.x`, make A-102's joined owner the block admin; `ba.a` becomes a plain owner of their flat. Then change the new admin's flat contact: they lose both roles, and the next owner of that flat becomes admin on joining (spec US6 scenarios 1–9; quickstart #18–20).

### Tests for User Story 6 ⚠️ write first, must fail

- [X] T069 [P] [US6] pgTAP tests in `supabase/tests/60_block_admin_handover.test.sql`: a second active block admin in the same block is rejected by the unique index; `transfer_block_admin(flat_id)` by the apartment admin and by the current block admin ends the old admin's `block_admin` membership, keeps their owner memberships, and creates one for the flat's joined owner; it fails with `NOT_A_JOINED_OWNER` for a flat with no joined owner, `42501` for owners and for admins of other blocks or apartments; `update_flat` replacing the contact of a flat owned by the current block admin ends their owner and block admin memberships and sets `flats.admin_transfer_pending`; `claim_owner_invitations()` for that flat grants `block_admin` only while the block has no active admin, and clears the flag; the apartment admin membership is never changed; every change writes `audit_log` rows
- [X] T070 [P] [US6] Component test in `__tests__/features/flats/BlockAdminAction.test.tsx`: "Make block admin" shown only to admins and only on joined flats that aren't already the admin's; the confirmation names both people; the owner-replacement warning adds "this person is the block admin and will lose the admin role" when the flat's owner is the block admin

### Implementation for User Story 6

- [X] T071 [US6] Create `supabase/migrations/0009_block_admin_handover.sql`: partial unique index for one active block admin per block per `data-model.md → memberships.role`, `memberships.block_id`, `memberships.ended_at`; add the column per `data-model.md → flats.admin_transfer_pending`; `SECURITY DEFINER` RPC `transfer_block_admin(p_flat_id uuid)` (`search_path = ''`, explicit `is_block_admin` check on the caller, requires exactly one active owner membership on the flat, else `NOT_A_JOINED_OWNER`) (research R21)
- [X] T072 [US6] In `supabase/migrations/0009_block_admin_handover.sql`, `create or replace` `update_flat` (an owner replacement also ends a replaced owner's `block_admin` membership in that block and sets `flats.admin_transfer_pending`), `claim_owner_invitations()` (grants `block_admin` when the claimed flat has `admin_transfer_pending` and the block has no active admin, then clears the flag) and `flat_admin_list` (adds `owner_is_block_admin`); `transfer_block_admin` clears any pending flag in the block (research R21)
- [X] T073 [US6] Add `useTransferBlockAdmin()` (invalidates flats, flat admin list and memberships) to `src/features/flats/api.ts`
- [X] T074 [P] [US6] Create `src/features/flats/components/BlockAdminAction.tsx` (button + confirmation dialog naming the outgoing and incoming admin)
- [X] T075 [US6] Wire handover into the screens: a "Block admin" chip in `app/(app)/blocks/[blockId]/flats/index.tsx`; `BlockAdminAction` and the extra admin warning in the owner-replacement dialog in `app/(app)/blocks/[blockId]/flats/[flatId].tsx`
- [X] T076 [US6] When the signed-in user's own `block_admin` role ends (handover or replacement), refetch memberships and switch the UI to owner mode or the scope picker without a reload, in `src/features/scope/ScopeProvider.tsx`

**Checkpoint**: All user stories work independently.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T077 [P] Add a pgTAP guard in `supabase/tests/99_rls_enabled.test.sql` asserting that every table in `public` has RLS enabled and that `audit_log` has no write grants for `anon`/`authenticated`
- [X] T078 [P] Create the audit history list (who, when, old → new) in `src/features/audit/AuditHistory.tsx` with `useAuditLog(tableName, rowId)` in `src/features/audit/api.ts`; show it on `app/(app)/blocks/[blockId]/flats/[flatId].tsx` and both settings screens for admins (FR-029, quickstart #17)
- [X] T079 [P] Add an app-shell-only Workbox service worker generated after export in `scripts/generate-sw.js`, wired into `npm run build:web` in `package.json` (research R19)
- [X] T080 [P] Add a daily keep-alive workflow in `.github/workflows/keepalive.yml` that queries the hosted Supabase REST endpoint using repo secrets
- [X] T081 [P] Document hosted setup (Supabase project, SMTP, Google OAuth, Edge Function secrets, Cloudflare Pages build `npm run build:web` → `dist/`, redirect URLs) in `docs/deploy.md`
- [X] T082 Accessibility and simplicity pass on all screens in `app/(app)/`: tap targets ≥ 48 dp, font scaling, contrast in light and dark themes, each task in at most 3 steps (Principle II)
- [ ] T083 Run every scenario in `specs/001-flats-and-settings/quickstart.md` (automated checks, manual table, web release check), time SC-001 (one flat under 1 min), SC-002 (invite to joined under 3 min, ≤ 3 steps) and the plan's performance goals (lists load under 2 s, saves under 1 s on a throttled "Fast 4G" browser profile), and record the results in `specs/001-flats-and-settings/checklists/quickstart-run.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none
- **Foundational (Phase 2)**: needs Setup; **blocks all stories**
- **US1 (Phase 3)**: needs Foundational
- **US2 (Phase 4)**: needs US1 (invitations attach to flats; `0005` replaces `update_flat` and `flat_admin_list` from `0004`)
- **US3 (Phase 5)**: needs Foundational only (settings tables exist from T011)
- **US4 (Phase 6)**: needs Foundational; reuses `src/features/settings/schemas.ts` and `api.ts` from US3, so run it after US3, or create those files first if run in parallel
- **US5 (Phase 7)**: needs US1 (meters table, flat details screen)
- **US6 (Phase 8)**: needs US2 (owner memberships, `claim_owner_invitations`, `update_flat` replacement logic); `0009` replaces those functions and `flat_admin_list` again
- **Polish (Phase 9)**: after the desired stories

```text
Setup → Foundational ─┬─ US1 ─┬─ US2 ── US6
                      │       └─ US5
                      └─ US3 ── US4
                                  └──→ Polish
```

### Within Each Story

Tests (failing) → migration → schemas → api hooks → components → screens.
Tasks that edit the same file are sequential: `0001_foundation.sql` (T008→T009), `0004_flats.sql` (T027→T030), `0005_invitations.sql` (T040→T041), `0009_block_admin_handover.sql` (T071→T072), `src/features/flats/api.ts` (T032→T066→T073), `src/features/settings/api.ts` (T054→T060), `[flatId].tsx` (T036→T047→T068→T075→T078), `flats/index.tsx` (T034→T047→T075), `ScopeProvider.tsx` (T021→T076).

### Parallel Opportunities

- Setup: T003, T004, T006, T007
- Foundational: T012, T013 alongside the migrations; T015–T019 in parallel
- After Foundational: the **US1 track** (US1 → US2/US5) and the **settings track** (US3 → US4) can run in parallel
- Within each story, all test tasks marked [P] run together

---

## Parallel Example: User Story 1

```bash
# Tests first, in parallel:
Task: "pgTAP access tests in supabase/tests/10_flats_rls.test.sql"
Task: "pgTAP RPC/constraint tests in supabase/tests/11_flats_rpc.test.sql"
Task: "Flat Zod schema tests in __tests__/features/flats/schemas.test.ts"
Task: "FlatForm/FlatList component tests in __tests__/features/flats/"

# After the migration (T027–T030), in parallel:
Task: "Zod schemas in src/features/flats/schemas.ts"
Task: "FlatForm and FlatListItem in src/features/flats/components/"
```

## Parallel Example: User Story 3

```bash
Task: "pgTAP tests in supabase/tests/30_apartment_settings.test.sql"
Task: "Settings schema tests in __tests__/features/settings/schemas.test.ts"
Task: "Apartment settings screen test in __tests__/features/settings/ApartmentSettings.test.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup → Phase 2 Foundational
2. Phase 3 US1: admins manage flats; access isolation is proven by pgTAP
3. **Stop and validate**: quickstart #7–9 and #14–16 pass, then deploy the web build for admins

### Incremental Delivery

1. + US2 → owners can join (first owner-facing release)
2. + US3 → apartment defaults editable
3. + US4 → per-block overrides
4. + US5 → meter corrections
5. + US6 → block admin handover
6. Polish → audit view, PWA service worker, keep-alive, docs, full quickstart run

---

## Notes

- [P] = different files and no dependency on incomplete tasks
- Every migration must keep `supabase db reset` working from scratch
- Never put the service-role key in `app/` or `src/`; only `supabase/functions/` uses it
- Money only goes from client to server as strings; the client only formats paise for display
- Commit after each task or logical group, and stop at any checkpoint to validate

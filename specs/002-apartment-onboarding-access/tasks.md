# Tasks: Apartment Onboarding and Access Management

**Input**: Design documents in `/specs/002-apartment-onboarding-access/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: Feature 001 foundation (migrations 0001-0010, `src/features/*`, CI) is in place.

**Tests**: Required by constitution Principle IX (database isolation tests are NON-NEGOTIABLE), so test tasks are included.

**Organization**: Grouped by user story. Field constraints are cited from [data-model.md](./data-model.md) (`Entity.field`) and are not restated.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story the task belongs to

## Phase 1: Setup

- [ ] T001 Add pgTAP file placeholders `supabase/tests/80_apartment_lifecycle.test.sql` through `86_phone_gate.test.sql` and a numbering note in `supabase/README.md`
- [ ] T002 [P] Create feature folders `src/features/platform/`, `src/features/blocks/`, `src/features/support/` and test folders `__tests__/features/{platform,blocks,support,auth,scope}/`
- [ ] T003 [P] Add Google provider and local redirect URLs to `supabase/config.jsonc`; add `EXPO_PUBLIC_PHONE_OTP_ENABLED` (default false) to the env example and `docs/deploy.md`

---

## Phase 2: Foundational (blocks all user stories)

- [X] T004 Create `supabase/migrations/0011_apartment_lifecycle.sql` part 1: add `apartments.suspended_at` per data-model.md `apartments.suspended_at`, and replace `is_apartment_admin`, `is_apartment_member`, `is_block_admin`, `is_block_member` with `create or replace` so they require an active apartment (research R2); keep grants and `search_path` as in 0001
- [X] T005 Create `supabase/migrations/0012_staff_invitations.sql` part 1: table `staff_invitations` with fields and CHECKs from data-model.md `staff_invitations.role`, `staff_invitations.block_id`, `staff_invitations.email`, `staff_invitations.status`, `staff_invitations.expires_at`; partial unique index for one pending invitation; RLS enabled; attach the audit trigger
- [X] T006 Create `supabase/migrations/0014_support_access.sql` part 1: tables `support_access` (data-model.md `support_access.hours`, `support_access.expires_at`, `support_access.revoked_at`) and `support_access_log` (data-model.md `support_access_log.event`, append-only: no UPDATE/DELETE policy or grant); RLS enabled; audit trigger on `support_access`; function `has_support_access(apartment_id)` per research R4
- [ ] T007 [P] Extend `src/lib/errors.ts` with the new error codes from [database-api.md](./contracts/database-api.md) and add a case to `__tests__/lib/errors.test.ts`
- [ ] T008 [P] Extend `src/features/scope/api.ts` with `my_scopes()` (including `suspended_count`) and types
- [ ] T009 Update `supabase/seed.sql` with one super admin, a `paid` and a `free` apartment, an apartment admin, a block admin, an owner in two blocks, and a user with memberships in two apartments

**Checkpoint**: helpers suspension-aware, new tables exist, seed supports all stories.

---

## Phase 3: User Story 1 - Super admin onboards an apartment (P1) MVP

**Goal**: Create an apartment with name and address, assign an apartment admin by email.

**Independent Test**: Create an apartment, assign an admin, admin signs in and sees it with block `Main`.

### Tests

- [ ] T010 [P] [US1] pgTAP `supabase/tests/80_apartment_lifecycle.test.sql`: only the super admin can call `create_apartment` and `assign_apartment_admin`; apartment admin, block admin, owner and anonymous are denied; empty name or address rejected; `Main` block and settings rows exist after create
- [ ] T011 [P] [US1] pgTAP `supabase/tests/81_staff_invitations.test.sql`: claim creates an apartment admin membership only for a matching verified email; expired and cancelled invitations do not claim; replacing the admin ends the old membership; another apartment's users cannot read the invitation
- [X] T012 [P] [US1] Jest `__tests__/features/platform/schemas.test.ts` for the apartment form schema (name, address, admin email)
- [X] T013 [P] [US1] RNTL `__tests__/features/platform/ApartmentForm.test.tsx`: validation messages and successful submit

### Implementation

- [X] T014 [US1] In `0011_apartment_lifecycle.sql` add `create_apartment(name, address)` (super admin only; creates `Main` block; audited), respecting `apartments.name` limits from the 001 data-model
- [X] T015 [US1] In `0012_staff_invitations.sql` add `assign_apartment_admin(apartment_id, email)` and `claim_staff_invitations()` (contracts/database-api.md)
- [X] T016 [P] [US1] Edge Function `supabase/functions/send-staff-invite/` (index.ts, handler.ts) per [edge-functions.md](./contracts/edge-functions.md), with Jest test `__tests__/functions/sendStaffInvite.test.ts`; add `supabase/templates/` text if needed
- [X] T017 [P] [US1] Zod schema and API in `src/features/platform/schemas.ts` and `src/features/platform/api.ts` (TanStack Query mutations for create and assign)
- [X] T018 [US1] `src/features/platform/components/ApartmentForm.tsx` (React Hook Form + Zod, large tap targets) and route `app/(app)/admin/apartments/new.tsx`
- [X] T019 [US1] Call `claim_staff_invitations()` after sign-in in `src/features/auth/AuthProvider.tsx`

**Checkpoint**: US1 works end to end and is demonstrable alone.

---

## Phase 4: User Story 2 - Sign in with email link or Google (P1)

**Goal**: Magic link and Google sign-in; phone OTP only for paid apartments and off by default.

**Independent Test**: Sign in with each method; phone option refused for a free apartment.

### Tests

- [ ] T020 [P] [US2] pgTAP `supabase/tests/86_phone_gate.test.sql`: `phone_signin_allowed` true only for a known phone in an active paid apartment; false for free, suspended, unknown phones; not executable by `authenticated` or `anon`
- [ ] T021 [P] [US2] Jest `__tests__/features/auth/signInOptions.test.ts`: phone option hidden when the flag is off; unknown-email message is neutral
- [ ] T022 [P] [US2] RNTL `__tests__/features/auth/SignIn.test.tsx`: magic link and Google buttons call the right auth methods

### Implementation

- [ ] T023 [US2] Create `supabase/migrations/0016_phone_plan_gate.sql` with `phone_signin_allowed(phone)` (service role only; uses `normalize_mobile` from 0004)
- [ ] T024 [P] [US2] Edge Function `supabase/functions/send-sms-hook/` per edge-functions.md, with Jest test `__tests__/functions/sendSmsHook.test.ts`; documented as disabled by default
- [ ] T025 [US2] Replace `app/(auth)/sign-in.tsx` with magic link, Google (OAuth redirect, research R7) and flagged phone option, using `src/features/auth/signInOptions.ts`
- [ ] T026 [US2] Make sign-in errors non-revealing in `src/lib/errors.ts` (same message for unknown and unregistered users)

---

## Phase 5: User Story 3 - Suspend or reactivate an apartment (P2)

**Goal**: Suspended apartments lose access immediately; data is untouched; reactivation restores it.

**Independent Test**: Suspend, confirm users blocked, reactivate, confirm identical data.

### Tests

- [ ] T027 [P] [US3] pgTAP `supabase/tests/82_suspension.test.sql`: a suspended apartment's admin, block admin and owner read and write zero rows; row counts and checksums are identical after reactivation; a user with one active and one suspended apartment sees only the active one; only the super admin can call `set_apartment_status`
- [ ] T028 [P] [US3] RNTL `__tests__/features/platform/SuspendDialog.test.tsx` and `__tests__/features/auth/SuspendedGate.test.tsx`

### Implementation

- [X] T029 [US3] In `0011_apartment_lifecycle.sql` add `set_apartment_status(apartment_id, status)` (sets `apartments.status`, `apartments.suspended_at`; audited; no data change)
- [ ] T030 [US3] Add `my_scopes()` in `supabase/migrations/0015_platform_overview.sql` (active memberships in active apartments plus `suspended_count`)
- [ ] T031 [US3] `src/features/auth/SuspendedGate.tsx`: when the user has no active scope and `suspended_count > 0`, show the notice from [screens.md](./contracts/screens.md) and sign out; wire into `app/_layout.tsx`
- [ ] T032 [US3] Suspend and Reactivate with confirmation dialog in `app/(app)/admin/apartments/[apartmentId].tsx` and `src/features/platform/components/StatusDialog.tsx`
- [ ] T033 [P] [US3] Optional session revoke call after suspension (edge-functions.md); failure must not affect the status change

---

## Phase 6: User Story 4 - Super admin platform overview (P2)

**Goal**: Four counts and an apartment list, no resident data.

**Independent Test**: Counts shown; super admin cannot select from flats, memberships or contacts.

### Tests

- [ ] T034 [P] [US4] pgTAP `supabase/tests/83_platform_overview.test.sql`: counts match seeded data (active user = signed in within 30 days in an active apartment); non-super-admins are denied; super admin direct SELECT on flats, memberships, flat_owner_contacts, meters returns zero rows; `list_apartments()` returns only the allowed columns
- [ ] T035 [P] [US4] RNTL `__tests__/features/platform/Overview.test.tsx`

### Implementation

- [ ] T036 [US4] In `0015_platform_overview.sql` add `platform_overview()` and `list_apartments()` (research R5), and an `apartments` SELECT policy limited to name, address, status, plan for the platform admin (use `list_apartments()`; no wider table policy)
- [ ] T037 [P] [US4] `src/features/platform/api.ts` queries and `src/features/platform/components/CountCards.tsx`
- [ ] T038 [US4] Route `app/(app)/admin/index.tsx` (count cards, apartment list, Add apartment) and redirect super admins there from `app/(app)/index.tsx`

---

## Phase 7: User Story 5 - Blocks and block admins (P2)

**Goal**: Apartment admin creates blocks and assigns block admins; `Main` is the default.

**Independent Test**: New apartment has `Main`; add a block; assign a block admin who manages only that block.

### Tests

- [ ] T039 [P] [US5] pgTAP `supabase/tests/84_blocks_admin.test.sql`: only the apartment admin creates or renames blocks; duplicate name (case-insensitive) rejected; last block cannot be deleted; block admin of block A cannot read or write block B; another apartment's admin is denied; owner cannot write
- [ ] T040 [P] [US5] Jest `__tests__/features/blocks/schemas.test.ts` and RNTL `__tests__/features/blocks/BlockList.test.tsx`

### Implementation

- [ ] T041 [US5] Create `supabase/migrations/0013_blocks_admin.sql` with `create_block`, `rename_block`, a guard preventing deletion of the last block, and `assign_block_admin(block_id, email)` (staff invitation, or promote a joined owner via the 001 `transfer_block_admin` logic); audited
- [ ] T042 [P] [US5] `src/features/blocks/schemas.ts` and `src/features/blocks/api.ts`
- [ ] T043 [US5] `src/features/blocks/components/BlockForm.tsx`, `AssignBlockAdmin.tsx` and route `app/(app)/apartment/blocks.tsx`

---

## Phase 8: User Story 6 - Switch apartments and blocks (P3)

**Goal**: Multi-membership users switch scope; data reflects only the selection.

**Independent Test**: User in two blocks switches and sees only that block's data.

### Tests

- [ ] T044 [P] [US6] Jest `__tests__/features/scope/buildScopeOptions.test.ts` extended for multiple apartments, apartment admin plus owner elsewhere, and suspended-apartment exclusion
- [ ] T045 [P] [US6] RNTL `__tests__/features/scope/ScopeSwitcher.test.tsx`: hidden for one membership; switching clears cached queries

### Implementation

- [ ] T046 [US6] Extend `src/features/scope/ScopeProvider.tsx` to use `my_scopes()`, persist the selection, and clear the TanStack Query cache on switch (research R8)
- [ ] T047 [US6] Update `src/components/ScopeSwitcher.tsx` and `src/components/AppHeader.tsx` to list apartments and blocks and hide when only one choice exists

---

## Phase 9: User Story 7 - Time-limited support access (P3)

**Goal**: Apartment admin grants the super admin support access for set hours; logged; auto-expires.

**Independent Test**: Grant 1 hour, super admin reads, log shows entries, access ends at expiry or revoke.

### Tests

- [ ] T048 [P] [US7] pgTAP `supabase/tests/85_support_access.test.sql`: no grant denies `support_read_apartment`; active grant allows it and writes a `used` log row; denied at and after `support_access.expires_at` (use a past-dated grant), after `support_access.revoked_at`, for a different apartment's grant, and for non-super-admins; hours outside the allowed range rejected; only an apartment admin of that apartment grants or revokes; log rows cannot be updated or deleted by any app role; owner and block admin cannot read the log
- [ ] T049 [P] [US7] Jest `__tests__/features/support/schemas.test.ts` and RNTL `__tests__/features/support/SupportAccess.test.tsx` (presets, countdown, revoke)

### Implementation

- [ ] T050 [US7] In `0014_support_access.sql` add `grant_support_access`, `revoke_support_access` (log `granted` and `revoked` via the RPCs), `support_access_log(apartment_id)`, and `support_read_apartment(apartment_id)` (logs `used`; read-only blocks and flats summary)
- [ ] T051 [P] [US7] `src/features/support/schemas.ts`, `src/features/support/api.ts`
- [ ] T052 [US7] Route `app/(app)/apartment/support-access.tsx` with presets 2, 8, 24, 72 hours, custom hours, active grant countdown, Revoke and log list
- [ ] T053 [US7] Route `app/(app)/support/[apartmentId].tsx` (read-only; redirect when the grant ends) and link from the admin apartment screen

---

## Phase 10: Polish and Cross-Cutting

- [ ] T054 [P] Add `supabase/tests/99_rls_enabled.test.sql` coverage for `staff_invitations`, `support_access`, `support_access_log`
- [ ] T055 [P] Verify the audit history lists apartment create, admin assignment, suspend, reactivate, block and support events; update `src/features/audit/format.ts` labels
- [ ] T056 [P] Check every new screen in a mobile browser width, light and dark themes, tap target size, and the 3-step rule
- [ ] T057 Update `.github/workflows/ci.yml` so the new pgTAP files and Jest suites run; confirm `expo export --platform web` and the PWA build still succeed
- [ ] T058 Run the manual scenarios in [quickstart.md](./quickstart.md) and record the result in `specs/002-apartment-onboarding-access/checklists/quickstart-run.md`
- [ ] T059 Update `docs/deploy.md` with Google provider setup, phone OTP flag and hook setup, and the Cloudflare Pages deploy check

---

## Dependencies and Order

- Setup (P1) then Foundational (P2) block all stories.
- US1 and US2 are independent of each other after Foundational; do US1 first (MVP).
- US3 needs US1 (an apartment to suspend). US4 needs US1 data. US5 needs US1 (apartment and `Main`). US6 needs US5 for multiple blocks (or seed data). US7 needs US1 and US4 (super admin area).
- Within a story: tests, then migration functions, then API, then UI.
- Migration order is fixed: 0011, 0012, 0013, 0014, 0015, 0016. Tasks T004-T006 create the file parts the later tasks extend, so do them in the stated order.

```text
Setup -> Foundational -> US1 -> US3 -> US4 -> US7
                    \-> US2        \-> US5 -> US6
```

## Parallel Examples

- US1: T010, T011, T012, T013 together; then T016 and T017 together.
- US3: T027 and T028 together.
- US5: T039 and T040 together, then T042 alongside T041.
- After Foundational, US1 and US2 can run in parallel with different people.

## Implementation Strategy

- **MVP**: Phases 1-3 (US1) gives a working onboarding flow. Add US2 next for sign-in completeness.
- **Increment**: US3 and US4, then US5, US6, US7. Each story ends with its checkpoint tests passing in CI.
- Constitution gates: do not mark a story done until its pgTAP isolation tests pass.

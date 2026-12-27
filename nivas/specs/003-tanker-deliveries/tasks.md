# Tasks: Tanker Deliveries

**Input**: Design documents in `/specs/003-tanker-deliveries/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: Features 001 and 002 in place (blocks, roles, `effective_block_settings`, `audit_row_change`, `audit_history`, `rupees_to_paise`, `kl_to_litres`, support access tables, migrations through 0016).

**Tests**: Required by constitution Principle IX (calculation and isolation tests are NON-NEGOTIABLE), so test tasks are included.

**Organization**: Grouped by user story. Field constraints are cited from [data-model.md](./data-model.md) (`Entity.field`) and are not restated.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story the task belongs to

## Phase 1: Setup

- [X] T001 Create folders `src/features/tankers/components/`, `app/(app)/blocks/[blockId]/tankers/`, `__tests__/features/tankers/`
- [X] T002 [P] Add `tankers` entry-point link from the block home screen `app/(app)/blocks/[blockId]/flats/index.tsx` (or the block navigation component used there) to `/blocks/[blockId]/tankers`
- [X] T003 [P] Add tanker error codes and messages from [database-api.md](./contracts/database-api.md) to `src/lib/errors.ts` (`DATE_OUT_OF_MONTH`, `INVALID_TANKER_COUNT`, `INVALID_RATE`, `INVALID_CAPACITY`, `INVALID_VENDOR`, `INVALID_NOTE`, `MONTH_CLOSED`) with cases in `__tests__/lib/errors.test.ts`

---

## Phase 2: Foundational (blocks all user stories)

- [X] T004 Create `supabase/migrations/0017_tanker_deliveries.sql`: table `tanker_deliveries` with every field and constraint from data-model.md `tanker_deliveries.apartment_id`, `tanker_deliveries.block_id`, `tanker_deliveries.delivery_date`, `tanker_deliveries.tanker_count`, `tanker_deliveries.rate_paise`, `tanker_deliveries.capacity_litres`, `tanker_deliveries.vendor`, `tanker_deliveries.note`, `tanker_deliveries.created_by`; composite FK to `blocks (apartment_id, id)`; index `(block_id, delivery_date, created_at)`; `set_updated_at` trigger; `audit_row_change` trigger
- [X] T005 In `0017_tanker_deliveries.sql` add `month_is_closed(block_id, month)` (returns false; replaced by a later feature, research R4) and the closed-month guard trigger raising `MONTH_CLOSED` for the old or new date on insert, update and delete
- [X] T006 In `0017_tanker_deliveries.sql` enable RLS and add policies: SELECT using `is_block_member(block_id)`; INSERT, UPDATE and DELETE using and with check `is_block_admin(block_id)`; revoke all from `anon`; no super admin policy (research R6)
- [ ] T007 [P] Extend `supabase/tests/99_rls_enabled.test.sql` to cover `tanker_deliveries`
- [ ] T008 [P] Update `supabase/seed.sql` with block A default tanker rate, one block admin, one owner of block A, and an empty tanker month for Apartment X
- [X] T009 [P] Create month helpers in `src/features/tankers/month.ts` (first-of-month value, previous and next month, in-month check, month label) with tests in `__tests__/features/tankers/month.test.ts`
- [X] T010 [P] Extend `src/lib/format.ts` with whole-paise to rupees with 2 decimals formatting and a dash for null, with cases in `__tests__/lib/format.test.ts` (formatting only, no arithmetic)

**Checkpoint**: table, RLS, closed-month guard, helpers exist.

---

## Phase 3: User Story 1 - Record a tanker delivery (P1) MVP

**Goal**: Admin adds a delivery with pre-filled rate and capacity, per-entry changes, month-bound date.

**Independent Test**: Add a delivery by entering only count and vendor; it appears with pre-filled values; defaults unchanged.

### Tests

- [ ] T011 [P] [US1] pgTAP `supabase/tests/91_tanker_rpcs.test.sql` (add part): `add_tanker_delivery` stores trimmed vendor and note, rupees to paise and KL to litres exactly (for example 7.5 KL = 7500 L, ₹1,400.50 = 140050 paise); refuses a date outside the month, count below 1, negative rate, rate with 3 decimals, capacity 0 or above 50, blank vendor, over-long note; allows two deliveries on the same date; ignores a client-supplied apartment id; does not change block settings
- [ ] T012 [P] [US1] pgTAP `supabase/tests/91_tanker_rpcs.test.sql` (prefill part): `tanker_prefill` returns the block default when no entries, the latest entry after one is added (latest by date then creation), and null rate with `block_default` source when the tanker rate is not set
- [X] T013 [P] [US1] Jest `__tests__/features/tankers/schemas.test.ts` for the delivery form schema
- [X] T014 [P] [US1] RNTL `__tests__/features/tankers/DeliveryForm.test.tsx`: pre-filled values shown, validation messages, valid submit, server error shown

### Implementation

- [X] T015 [US1] Create `supabase/migrations/0018_tanker_functions.sql` with `add_tanker_delivery(...)` (SECURITY INVOKER; derives `apartment_id` from the block; converts with `rupees_to_paise` and `kl_to_litres`; validates per data-model.md `tanker_deliveries.delivery_date`, `tanker_deliveries.tanker_count`, `tanker_deliveries.rate_paise`, `tanker_deliveries.capacity_litres`, `tanker_deliveries.vendor`, `tanker_deliveries.note`; raises the codes in database-api.md)
- [X] T016 [US1] In `0018_tanker_functions.sql` add `tanker_prefill(block_id)` (last entry, else `effective_block_settings`; research R3), block admin only
- [X] T017 [P] [US1] `src/features/tankers/schemas.ts` Zod form schema (date, count, rate, capacity, vendor, note) mirroring the same data-model.md fields for instant feedback; the database stays the authority
- [X] T018 [P] [US1] `src/features/tankers/api.ts`: `usePrefill`, `useAddDelivery` (TanStack Query; invalidate tanker keys on success)
- [X] T019 [US1] `src/features/tankers/components/DeliveryForm.tsx` (React Hook Form + Zod, large tap targets, only count and vendor required to type) and route `app/(app)/blocks/[blockId]/tankers/new.tsx` (default date today if inside the selected month, else the first day)

**Checkpoint**: US1 works end to end and is demonstrable alone.

---

## Phase 4: User Story 2 - Date-wise list and running month summary (P1)

**Goal**: Month list in date order plus total tankers, total cost, total KL, average rate, cost per KL, all from the database.

**Independent Test**: 15 at ₹1,400 and 8 at ₹1,200, both 10 KL, give 23, ₹30,600, 230 KL, ₹1,330.43, ₹133.04.

### Tests

- [ ] T020 [P] [US2] pgTAP `supabase/tests/90_tanker_calculations.test.sql`: the worked example returns 23, 3060000, 230000, 133043, 13304; average equals total cost divided by total tankers and differs from the mean of rates in a case where they differ (for example rates 1400 and 1200 with counts 15 and 8); final-step rounding (a case that rounds up and one that rounds down); fractional capacity (7.5 KL) converts exactly via litres; empty month returns zeros and nulls; zero total litres cannot occur but a month with no rows returns null averages; only the selected month's rows are included
- [X] T021 [P] [US2] RNTL `__tests__/features/tankers/MonthScreen.test.tsx`: summary shows the example values, dashes when empty, list ordered by date, month picker changes the month, owners see no add control

### Implementation

- [X] T022 [US2] In `0018_tanker_functions.sql` add `tanker_month_summary(block_id, month)` per data-model.md formulas (exact sums in `bigint`/`numeric`; divide totals; round once; null on zero divisor; SECURITY INVOKER so RLS applies)
- [X] T023 [P] [US2] `src/features/tankers/api.ts`: `useDeliveries(blockId, month)` (select ordered by `delivery_date, created_at`) and `useMonthSummary(blockId, month)`; keys cleared on block switch
- [X] T024 [P] [US2] Components `MonthPicker.tsx`, `MonthSummary.tsx`, `DeliveryListItem.tsx` in `src/features/tankers/components/` (display only; use `formatPaise`, `formatKl`)
- [X] T025 [US2] Route `app/(app)/blocks/[blockId]/tankers/index.tsx` (month picker, summary card, list, Add delivery for admins only)

---

## Phase 5: User Story 3 - Correct or remove an entry until the month closes (P2)

**Goal**: Edit and delete while open; refused once closed.

**Independent Test**: Edit and delete in an open month; with `month_is_closed` forced true, every change is refused.

### Tests

- [ ] T026 [P] [US3] pgTAP `supabase/tests/91_tanker_rpcs.test.sql` (edit part): update changes all fields and the summary; moving the date outside the month is refused; delete removes the row and the summary updates; closed month (temporarily replace `month_is_closed` inside the test transaction) refuses insert, update, delete, and an update that moves a row into or out of a closed month; direct table writes are refused too (trigger, not only the RPC)
- [ ] T027 [P] [US3] RNTL `__tests__/features/tankers/EditDelivery.test.tsx`: saved values shown, delete asks for confirmation, closed-month message and read-only state

### Implementation

- [X] T028 [US3] In `0018_tanker_functions.sql` add `update_tanker_delivery(...)` and `delete_tanker_delivery(delivery_id)` (SECURITY INVOKER; same validation as T015; `NOT_FOUND` when not visible)
- [ ] T029 [P] [US3] `src/features/tankers/api.ts`: `useUpdateDelivery`, `useDeleteDelivery`, `useDelivery(deliveryId)`
- [ ] T030 [US3] Route `app/(app)/blocks/[blockId]/tankers/[deliveryId].tsx` reusing `DeliveryForm.tsx` with saved values, delete with confirmation, closed-month read-only state

---

## Phase 6: User Story 4 - Change history (P2)

**Goal**: Every add, edit and delete is visible with who, when, old and new values; log is append-only.

**Independent Test**: Add, edit, delete one entry; history shows three records with correct values.

### Tests

- [ ] T031 [P] [US4] pgTAP `supabase/tests/92_tanker_access.test.sql` (audit part): insert, update (changed columns only) and delete each write one audit row with the actor, old and new values; `tanker_history` returns them newest first including the deleted row; history rows cannot be updated or deleted by any app role; owner cannot read history
- [ ] T032 [P] [US4] Jest `__tests__/features/audit/format.test.ts` additions for tanker field labels and money and KL values in history

### Implementation

- [X] T033 [US4] In `0018_tanker_functions.sql` add `tanker_history(block_id, limit)` (SECURITY DEFINER with a block-admin check; actor email; includes deleted rows; research R5)
- [ ] T034 [US4] Extend `src/features/audit/format.ts` and `src/features/audit/api.ts` for `tanker_deliveries`, and show history on `app/(app)/blocks/[blockId]/tankers/[deliveryId].tsx` and as a block history section on `tankers/index.tsx` for admins

---

## Phase 7: User Story 5 - Block-only access (P3)

**Goal**: Only the block's admin writes; members read; everyone else is blocked; super admin only via logged support summary.

**Independent Test**: Run every action as each persona in the [access matrix](./contracts/access-matrix.md).

### Tests

- [ ] T035 [P] [US5] pgTAP `supabase/tests/92_tanker_access.test.sql` (isolation part): block admin of A can write in A; owner of A reads but cannot insert, update or delete; admin of block B cannot read or write A's rows; admin of another apartment cannot read or write; user with no membership reads zero rows; direct inserts with a mismatched apartment and block are refused; summary for another block returns nothing; a suspended apartment's admin reads and writes nothing; apartment admin can write in A
- [ ] T036 [P] [US5] pgTAP `supabase/tests/92_tanker_access.test.sql` (support part): super admin direct select returns zero rows; `support_read_tanker_summary` works with an active grant and writes a `used` log row; fails before a grant, at and after expiry, after revoke, for another apartment's grant, and for non-super-admins

### Implementation

- [X] T037 [US5] In `0018_tanker_functions.sql` add `support_read_tanker_summary(block_id, month)` (SECURITY DEFINER; requires `has_support_access`; inserts the `used` log row; returns the summary only; research R6); depends on feature 002 task T050 tables and log
- [ ] T038 [US5] Hide add, edit and delete controls for non-admins in `app/(app)/blocks/[blockId]/tankers/` screens using the scope role flags from `src/features/scope/ScopeProvider.tsx`; the database remains the authority
- [ ] T039 [US5] Clear tanker query caches on block switch in `src/features/scope/ScopeProvider.tsx` and add a test in `__tests__/features/scope/` that switching blocks shows only the selected block's deliveries

---

## Phase 8: Polish and Cross-Cutting

- [ ] T040 [P] Verify every new screen at mobile-browser width in light and dark themes, tap target size and the 3-step rule
- [ ] T041 [P] Update `.github/workflows/ci.yml` so the new pgTAP files and Jest suites run; confirm `npm run build:web` and the PWA output still succeed
- [ ] T042 Run the manual scenarios in [quickstart.md](./quickstart.md) and record the result in `specs/003-tanker-deliveries/checklists/quickstart-run.md`
- [ ] T043 [P] Document in `supabase/README.md` that `month_is_closed()` is the single hook the month-closing feature must replace

---

## Dependencies and Order

- Setup (P1) then Foundational (P2) block all stories.
- US1 first (MVP). US2 needs US1 data to be meaningful but its summary function is independent, so tests can use seeded rows.
- US3 needs US1 (an entry to edit). US4 needs US1 and US3 (edit and delete events). US5 needs US1; T037 needs feature 002's support access tables.
- Within a story: tests, then database functions, then API, then UI.
- Migration order: 0017 (T004-T006) then 0018 (T015, T016, T022, T028, T033, T037, in that order).

```text
Setup -> Foundational -> US1 -> US2
                          \-> US3 -> US4
                          \-> US5
```

## Parallel Examples

- US1: T011, T012, T013, T014 together; then T017 and T018 together.
- US2: T020 and T021 together; then T023 and T024 together.
- US3: T026 and T027 together.
- US4 and US5 tests (T031, T032, T035, T036) can run together once US1 exists.

## Implementation Strategy

- **MVP**: Phases 1-4 (US1 + US2) gives recording and the correct month summary, the core value.
- **Increment**: US3, then US4, then US5. Each story ends with its pgTAP and Jest tests passing in CI.
- Constitution gates: do not mark a story done until its isolation and calculation tests pass against the real database.

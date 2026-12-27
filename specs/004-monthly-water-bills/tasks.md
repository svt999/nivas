# Tasks: Monthly Meter Readings and Water Bills

**Input**: Design documents in `/specs/004-monthly-water-bills/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: Features 001 to 003 in place (flats, meters and the `locked_at` lock, `effective_block_settings`, `tanker_month_summary`, `month_is_closed`, `audit_row_change`, support access tables, migrations through 0018).

**Tests**: Required by constitution Principle IX (calculation and isolation tests are NON-NEGOTIABLE), so test tasks are included.

**Organization**: Grouped by user story in priority order (P1 stories first). Field constraints are cited from [data-model.md](./data-model.md) (`Entity.field`) and are not restated.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story the task belongs to

## Phase 1: Setup

- [X] T001 Create folders `src/features/billing/components/`, `app/(app)/blocks/[blockId]/billing/`, `__tests__/features/billing/`
- [ ] T002 [P] Add dependencies `expo-image-picker` and `expo-image-manipulator` with `npx expo install` and confirm `npm run build:web` still succeeds (research R6)
- [X] T003 [P] Add a "Billing" entry link from `app/(app)/blocks/[blockId]/flats/index.tsx` to `/blocks/[blockId]/billing`
- [X] T004 [P] Add billing error codes and messages from [database-api.md](./contracts/database-api.md) to `src/lib/errors.ts` (`INVALID_READING`, `LOWER_READING_NEEDS_CHOICE`, `INVALID_ROLLOVER`, `INVALID_REPLACEMENT`, `NO_TANKER_ENTRIES`, `MISSING_READINGS` with flat numbers from details, `INVALID_PHOTO_PATH`) with cases in `__tests__/lib/errors.test.ts`

---

## Phase 2: Foundational (blocks all user stories)

- [X] T005 Create `supabase/migrations/0019_meter_readings.sql`: table `meter_readings` with every field and constraint from data-model.md `meter_readings.apartment_id`, `meter_readings.block_id`, `meter_readings.flat_id`, `meter_readings.billing_month`, `meter_readings.previous_reading`, `meter_readings.current_reading`, `meter_readings.handling`, `meter_readings.new_start_reading`, `meter_readings.note`, `meter_readings.litres_used`, `meter_readings.warning`, `meter_readings.warning_confirmed`, `meter_readings.photo_path`, `meter_readings.entered_by`; unique `(flat_id, billing_month)`; composite FKs; indexes; `set_updated_at` and `audit_row_change` triggers
- [X] T006 In `0019_meter_readings.sql` add table `bills` with every field and constraint from data-model.md `bills.apartment_id`, `bills.block_id`, `bills.flat_id`, `bills.billing_month`, `bills.reading_id`, `bills.litres_used`, `bills.tanker_cost_paise`, `bills.tanker_litres`, `bills.fixed_maintenance_paise`, `bills.water_charge_paise`, `bills.total_paise`, `bills.generated_at`, `bills.generated_by`; unique `(flat_id, billing_month)`; audit trigger
- [X] T007 In `0019_meter_readings.sql` add the closed-month guard triggers on both tables (raise `MONTH_CLOSED` using `month_is_closed(block_id, billing_month)` from 0017, for the old and new month on insert, update and delete)
- [X] T008 In `0019_meter_readings.sql` add `is_flat_owner(flat_id)` (SECURITY DEFINER, active owner membership of the caller, apartment must be active) and enable RLS on both tables with SELECT policies only: `is_block_admin(block_id) or is_flat_owner(flat_id)`; no INSERT, UPDATE or DELETE policy; revoke all from `anon` and revoke write privileges from `authenticated` (research R1, R7)
- [ ] T009 [P] Extend `supabase/tests/99_rls_enabled.test.sql` to cover `meter_readings` and `bills`
- [ ] T010 [P] Update `supabase/seed.sql` with a block admin, several active flats with 5-digit meters and starting readings, an owner of one flat, fixed maintenance of 100000 paise, and tanker deliveries for the previous month
- [X] T011 [P] Create `src/features/billing/reading.ts` with `previousMonth(today)` (reusing `shiftMonth` and `monthStart` from `src/features/tankers/month.ts`) and a pure `previewLitres(previous, current, digits, handling, newStart)` that mirrors the database subtraction (no money), with tests in `__tests__/features/billing/reading.test.ts` including the 92500 to 07500 rollover giving 15000
- [X] T012 [P] Create `src/features/billing/schemas.ts` (Zod): reading text (digits only, at most the flat's meter digits, kept with leading zeros as typed), replacement fields (new starting reading, note), and the handling choice, mirroring data-model.md `meter_readings.current_reading`, `meter_readings.new_start_reading`, `meter_readings.note`; tests in `__tests__/features/billing/schemas.test.ts`

**Checkpoint**: tables, RLS, guards, helpers exist; no function can write them yet.

---

## Phase 3: User Story 1 - Enter the month's readings for all flats (P1) MVP

**Goal**: One list of all active flats with the previous reading filled in; the admin types current readings and sees litres used.

**Independent Test**: Open a month, type current readings for several flats, and each shows the correct litres used.

### Tests

- [ ] T013 [P] [US1] pgTAP `supabase/tests/101_meter_readings.test.sql` (basic part): `billing_sheet` lists only active flats with previous reading from the last reading else the meter starting reading; `save_meter_reading` with handling `none` stores previous, current and litres used (1234 to 2234 gives 1000); first save sets `meters.locked_at`; a second save for the same flat and month updates; refuses a reading with more digits than the meter, negative values and a non-integer; flats with no reading come back as not entered; partial entry keeps saved rows
- [X] T014 [P] [US1] RNTL `__tests__/features/billing/ReadingRow.test.tsx`: previous reading shown padded to the meter digits, litres preview updates as the admin types, invalid input shows a message, saved status chip

### Implementation

- [X] T015 [US1] Create `supabase/migrations/0020_billing_functions.sql` part 1: `flat_previous_reading(flat_id, month)` (research R3), `meter_litres_used(...)` for handling `none` only for now, and `billing_sheet(block_id, month)` (SECURITY INVOKER; block admin only; active flats only; columns per [database-api.md](./contracts/database-api.md))
- [X] T016 [US1] In `0020_billing_functions.sql` add `save_meter_reading(flat_id, month, current_reading, handling, new_start_reading, note, confirm)` (SECURITY DEFINER; `search_path` empty; explicit `is_block_admin` check; month must be a first-of-month date; validates against the flat's current meter digits; derives previous reading, litres and `apartment_id`, `block_id` from the flat; sets `entered_by`; sets `meters.locked_at` on the first reading; returns `(saved, litres_used, warning)`); revoke from `anon`, grant to `authenticated`
- [X] T017 [P] [US1] `src/features/billing/api.ts`: `useBillingSheet(blockId, month)` and `useSaveReading(blockId, month)` (invalidate billing keys; clear on block switch)
- [X] T018 [US1] `src/features/billing/components/ReadingRow.tsx` (React Hook Form + Zod, large tap target, saves on blur or a Save button, status chip) and route `app/(app)/blocks/[blockId]/billing/index.tsx` with month picker (default previous month), all active flats, empty and error states

**Checkpoint**: US1 works end to end and is demonstrable alone.

---

## Phase 4: User Story 2 - Handle rollover and meter replacement (P1)

**Goal**: A lower current reading must be resolved as rolled over or replaced before saving.

**Independent Test**: Enter a lower reading and complete each choice; litres used is correct for each.

### Tests

- [ ] T019 [P] [US2] pgTAP `supabase/tests/100_billing_calculations.test.sql` (litres part): rollover on 5 digits with previous 92500 and current 07500 gives 15000; on 6 digits the limit is 1000000; a lower reading with handling `none` raises `LOWER_READING_NEEDS_CHOICE`; rollover with current at or above previous raises `INVALID_ROLLOVER`; replaced uses current minus the new start (new start 00100, current 00600 gives 500); replaced without a new start or a note raises `INVALID_REPLACEMENT`; current below the new start refused; new start with more digits than the meter refused; the next month's previous reading after a replacement is this month's current reading; equal readings give 0 litres
- [X] T020 [P] [US2] RNTL `__tests__/features/billing/LowerReadingDialog.test.tsx`: lower reading opens the dialog; Rolled over shows the computed litres; Meter replaced requires a new starting reading and a note; cancelling leaves the reading unsaved

### Implementation

- [X] T021 [US2] In `0020_billing_functions.sql` extend `meter_litres_used` and `save_meter_reading` for handling `rollover` and `replaced` per research R3, with the checks and error codes in database-api.md and the replacement fields from data-model.md `meter_readings.handling`, `meter_readings.new_start_reading`, `meter_readings.note`
- [X] T022 [US2] `src/features/billing/components/LowerReadingDialog.tsx` and wire it into `ReadingRow.tsx`: detect a lower reading using `previewLitres`, require the choice before the save call, pass `handling`, `new_start_reading` and `note`

---

## Phase 5: User Story 5 - Generate bills from tanker costs (P1)

**Goal**: Generate each flat's bill: fixed maintenance plus the water charge from total tanker cost over total litres, rounded once to the rupee.

**Independent Test**: With 23 tankers at 1,400 rupees of 10 KL, a flat using 15,000 litres gets a water charge of 2,100 rupees; with 15 at 1,400 and 8 at 1,200 it gets 1,996 rupees.

### Tests

- [ ] T023 [P] [US5] pgTAP `supabase/tests/100_billing_calculations.test.sql` (money part): the 23-tanker example gives water 210000 paise and total 310000 with fixed 100000; the 15 plus 8 tanker example gives water 199600 paise; rounding happens once at the end (a case where rounding the per-KL rate first would differ); litres-to-KL consistency with `tanker_month_summary`; the charge is always a multiple of 100 paise; the bill snapshot stores tanker cost, tanker litres, fixed maintenance and litres used
- [ ] T024 [P] [US5] pgTAP `supabase/tests/102_bills.test.sql` (generation part): `generate_bills` refuses with `NO_TANKER_ENTRIES` when the month has none; refuses with `MISSING_READINGS` listing the flat numbers when an active flat has no reading; inactive flats are not billed; uses the effective block fixed maintenance (block override beats the apartment default); returns status `new` for each bill; direct INSERT or UPDATE of `bills` by an admin is refused
- [X] T025 [P] [US5] RNTL `__tests__/features/billing/BillList.test.tsx`: each bill shows previous, current, litres, water, fixed and total; Generate is disabled with a reason until all flats have readings and tanker entries exist

### Implementation

- [X] T026 [US5] In `0020_billing_functions.sql` add `generate_bills(block_id, month)` (SECURITY DEFINER; explicit `is_block_admin` check; reads totals from `tanker_month_summary`; computes `water_charge_paise` per research R2 and `total_paise`; upserts bills with the snapshot fields from data-model.md `bills.tanker_cost_paise`, `bills.tanker_litres`, `bills.fixed_maintenance_paise`, `bills.water_charge_paise`, `bills.total_paise`; returns the per-flat result rows from database-api.md)
- [X] T027 [P] [US5] Month rate card: reuse `tanker_month_summary` from feature 003 (no new function; `month_rate` was dropped from the contract)
- [X] T028 [P] [US5] `src/features/billing/api.ts`: `useMonthRate`, `useBills(blockId, month)`, `useGenerateBills(blockId, month)`
- [X] T029 [US5] Components `BillList.tsx` and a rate card in `src/features/billing/components/`; route `app/(app)/blocks/[blockId]/billing/bills.tsx`; Generate button on `billing/index.tsx` showing the reason when disabled (missing flats listed, no tanker entries)

**Checkpoint**: a block can enter readings and produce correct bills.

---

## Phase 6: User Story 3 - Usage warnings with confirmation (P2)

**Goal**: Warn when usage is more than double the usual or close to zero; save only after confirmation.

**Independent Test**: Enter an unusually high reading and a near-zero reading, see the warnings, confirm and save.

### Tests

- [ ] T030 [P] [US3] pgTAP `supabase/tests/101_meter_readings.test.sql` (warning part): usual usage is the average of the previous three readings; a reading above double it returns warning `high` and, without confirm, saves nothing; with confirm it saves and stores `warning` and `warning_confirmed`; under 100 litres returns `low`; a flat with no earlier readings never gets `high`; exactly double does not warn; confirm without a warning behaves as a normal save
- [X] T031 [P] [US3] RNTL `__tests__/features/billing/WarningDialog.test.tsx`: shows the litres and reason, Confirm calls save with confirm true, Change leaves the reading unsaved

### Implementation

- [X] T032 [US3] In `0020_billing_functions.sql` add `flat_usual_usage(flat_id, month)` and extend `save_meter_reading` to return the warning per research R4 and to store data-model.md `meter_readings.warning` and `meter_readings.warning_confirmed` only when confirmed
- [X] T033 [US3] `src/features/billing/components/WarningDialog.tsx` and wire it into `ReadingRow.tsx`: on a returned warning show the dialog, then call the save again with confirm true

---

## Phase 7: User Story 6 - Regenerate bills and see what changed (P2)

**Goal**: After tanker or reading changes in an open month, regenerate and see which bills changed.

**Independent Test**: Generate bills, edit a tanker entry, regenerate, and see changed bills with old and new totals.

### Tests

- [ ] T034 [P] [US6] pgTAP `supabase/tests/102_bills.test.sql` (regeneration part): changing a tanker entry makes `bills_out_of_date` list the flats; regenerating returns `changed` with old and new water and total; a second regeneration returns all `unchanged` and writes no audit rows; a changed fixed maintenance or reading is detected; audit rows keep old and new values and the actor; a closed month (test double for `month_is_closed`) refuses regeneration and reading edits
- [ ] T035 [P] [US6] RNTL `__tests__/features/billing/ChangesSummary.test.tsx`: lists changed bills with old and new totals, shows the unchanged count, shows "no bills changed" when none, shows the out-of-date banner with Regenerate

### Implementation

- [X] T036 [US6] In `0020_billing_functions.sql` add `bills_out_of_date(block_id, month)` (compare each bill snapshot with current tanker totals, fixed maintenance and reading) and make `generate_bills` update a bill only when a value differs so unchanged bills write nothing (research R5)
- [ ] T037 [P] [US6] `src/features/billing/api.ts`: `useOutOfDate`; keep the last generation result for the screen
- [ ] T038 [US6] `src/features/billing/components/ChangesSummary.tsx` and the out-of-date banner plus Regenerate on `billing/bills.tsx`

---

## Phase 8: User Story 4 - Attach a meter photo (P3)

**Goal**: Attach, replace and remove a compressed meter photo per reading.

**Independent Test**: Attach a photo, reload and open it; another block's admin cannot open it.

### Tests

- [ ] T039 [P] [US4] pgTAP `supabase/tests/104_meter_photos.test.sql`: block admin can upload to the path of their own block and flat; another block's admin, another apartment's admin and an owner cannot upload; the flat's owner and block admins can read, other owners cannot; `set_reading_photo` accepts only a path matching the reading's apartment, block, flat and month and refuses others with `INVALID_PHOTO_PATH`; the bucket is private and limited to JPEG and 500 KB
- [ ] T040 [P] [US4] Jest `__tests__/features/billing/photo.test.ts`: builds the storage path `{apartment_id}/{block_id}/{flat_id}/{YYYY-MM}.jpg` and uses the compression settings (long side 1280 px, JPEG quality 0.6) with `expo-image-manipulator` mocked

### Implementation

- [ ] T041 [US4] Create `supabase/migrations/0021_meter_photos.sql`: private bucket `meter-photos` (JPEG, 500 KB), `storage.objects` policies per research R6 (SELECT for block admins and the flat's owner; INSERT, UPDATE, DELETE for the block admin of the path's block), and `set_reading_photo(reading_id, path)` validating the path against data-model.md `meter_readings.photo_path`
- [ ] T042 [P] [US4] `src/features/billing/photo.ts`: pick with `expo-image-picker`, resize and compress with `expo-image-manipulator`, upload with the Supabase client (fetch to blob so it works on web and native), call `set_reading_photo`, create a short-lived signed URL for viewing
- [ ] T043 [US4] `src/features/billing/components/PhotoButton.tsx` (attach, replace, remove, view) in `ReadingRow.tsx`; an upload failure must keep the reading saved and show a plain message

---

## Phase 9: User Story 7 - Block-only access (P3)

**Goal**: Only the block's admin writes; owners read their own flat; everyone else is blocked; the super admin only through a logged support function.

**Independent Test**: Run every action as each persona in the [access matrix](./contracts/access-matrix.md).

### Tests

- [ ] T044 [P] [US7] pgTAP `supabase/tests/103_billing_access.test.sql` (isolation part): block admin and apartment admin read and write in the block; an owner reads only their own flat's reading and bill and sees zero rows for other flats; owner cannot call `save_meter_reading`, `generate_bills` or `set_reading_photo`; admin of another block and of another apartment get `NOT_ALLOWED` or zero rows; a user with no membership reads nothing; forged direct writes of `litres_used`, `water_charge_paise` or `total_paise` are refused; a suspended apartment reads and writes nothing; closed month refuses every role
- [ ] T045 [P] [US7] pgTAP `supabase/tests/103_billing_access.test.sql` (support part): super admin direct select returns zero rows; `support_read_bills` works with an active grant and writes a `used` log row; fails before a grant, at and after expiry, after revoke, for another apartment's grant, and for non-super-admins

### Implementation

- [X] T046 [US7] In `0020_billing_functions.sql` add `my_flat_bills(month)` and `support_read_bills(block_id, month)` (SECURITY DEFINER; requires `has_support_access`; inserts the `used` log row; research R7); depends on the feature 002 support access tables
- [ ] T047 [US7] Owner view in `billing/bills.tsx`: owners see only their own bill, read-only; hide reading, photo, generate and regenerate controls for non-admins using the scope role flags in `src/features/scope/ScopeProvider.tsx`; the database remains the authority
- [ ] T048 [US7] Clear billing query caches on block switch in `src/features/scope/ScopeProvider.tsx` and add a test in `__tests__/features/scope/` that switching blocks shows only the selected block's billing data

---

## Phase 10: Polish and Cross-Cutting

- [ ] T049 [P] Add labels and money and litres formatting for readings and bills to `src/features/audit/format.ts` with cases in `__tests__/features/audit/format.test.ts`, and show reading and bill history to admins
- [ ] T050 [P] Verify every new screen at mobile-browser width in light and dark themes, tap target size, and the 3-step rule; confirm the photo flow works in a mobile browser
- [ ] T051 [P] Update `.github/workflows/ci.yml` so the new pgTAP files and Jest suites run; confirm `npm run build:web` and the PWA output still succeed
- [ ] T052 Run the manual scenarios in [quickstart.md](./quickstart.md) and record the result in `specs/004-monthly-water-bills/checklists/quickstart-run.md`
- [ ] T053 [P] Document in `supabase/README.md` that bills are written only by `generate_bills` and readings only by `save_meter_reading`, and that `month_is_closed()` guards both tables

---

## Dependencies and Order

- Setup (P1) then Foundational (P2) block all stories.
- US1 first (MVP). US2 extends the same save function and row, so it follows US1. US5 needs US1 and US2 (readings to bill) and feature 003 tanker data.
- US3 extends `save_meter_reading` (after US1 and US2). US6 needs US5. US4 needs US1 (a reading to attach to). US7 needs US1 and US5.
- Within a story: tests, then database functions, then API, then UI.
- Migration order: 0019 (T005-T008), then 0020 (T015, T016, T021, T026, T027, T032, T036, T046 in that order), then 0021 (T041).
- `0020_billing_functions.sql` is touched by several stories, so those database tasks run sequentially in the order above.

```text
Setup -> Foundational -> US1 -> US2 -> US5 -> US6
                           \-> US3     \-> US7
                           \-> US4
```

## Parallel Examples

- US1: T013 and T014 together; then T017 alongside T015.
- US2: T019 and T020 together.
- US5: T023, T024 and T025 together; then T027 and T028 together.
- US3, US4 and US7 test tasks (T030, T031, T039, T040, T044, T045) can run together once US1 exists.
- Foundational helpers T009 to T012 are independent of the migration tasks.

## Implementation Strategy

- **MVP**: Phases 1-5 (US1, US2, US5) gives readings with rollover and replacement, and correct bills from tanker costs, the core value.
- **Increment**: US3 (warnings), then US6 (regenerate and changes), then US4 (photos), then US7 (access polish and owner view). Each story ends with its pgTAP and Jest tests passing in CI.
- Constitution gates: do not mark a story done until its calculation and isolation tests pass against the real database.

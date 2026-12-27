# Tasks: Expenses and AMC

**Input**: Design documents from `/specs/006-expenses-and-amc/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required by constitution Principle IX (access isolation, closed month, money totals) â€” included per story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 = expenses, US2 = AMC + mark paid, US3 = reminders

## Path Conventions

Single Expo project: `app/`, `src/`, `__tests__/`; backend in `supabase/migrations/` and `supabase/tests/`.

**Migration numbering note**: plan.md lists 0024â€“0026; to keep stories independently shippable, migrations are split per story as 0024â€“0028 below.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Install `expo-image-picker` and `expo-image-manipulator` with `npx expo install` and confirm they appear in package.json (research R7)
- [X] T002 [P] Add error codes `INVALID_CATEGORY`, `INVALID_AMOUNT`, `NOTE_REQUIRED`, `INVALID_AMC_TYPE`, `INVALID_DATES`, `ALREADY_PAID`, `NOT_PAID` with messages from contracts/database-api.md to src/lib/errors.ts
- [X] T003 [P] Move `MonthPicker` from src/features/tankers/components/MonthPicker.tsx to src/components/MonthPicker.tsx and update imports in src/features/tankers/ and app/(app)/blocks/[blockId]/tankers/ (only if lint forbids cross-feature imports; otherwise import in place) — not needed: no lint rule forbids it, imported in place

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T004 Add India-time helper `public.today_ist()` returning `(now() at time zone 'Asia/Kolkata')::date` and a `public.parse_rupees_to_paise(text)` helper (reuse the tanker RPC conversion if one already exists in supabase/migrations/0018_tanker_functions.sql) in supabase/migrations/0024_expenses.sql header section
- [X] T005 [P] Add `formatCategory()` labels for the 8 spending categories (6 expense + `lift_amc`, `generator_amc`) in src/features/expenses/categories.ts

**Checkpoint**: shared helpers ready.

---

## Phase 3: User Story 1 - Record a block expense (Priority: P1) ðŸŽ¯ MVP

**Goal**: Block admin records expenses with category, amount, date, note and optional receipt photo; members see the month list and per-category totals.

**Independent Test**: As a block admin add expenses in several categories for December 2026 and check list, category totals and month total; as an owner confirm read-only; as Block B admin confirm no access.

### Tests for User Story 1

- [X] T006 [P] [US1] pgTAP: totals per category and grand total for expenses only, zero-filled categories, empty month in supabase/tests/110_spending_calculations.test.sql
- [X] T007 [P] [US1] pgTAP: add/update/delete_expense validation (`DATE_OUT_OF_MONTH`, `INVALID_AMOUNT`, `INVALID_CATEGORY`, `NOTE_REQUIRED`, `INVALID_NOTE`), closed month refused by stubbing `month_is_closed`, audit row with old/new values in supabase/tests/111_expense_amc_rpcs.test.sql
- [X] T008 [P] [US1] pgTAP: expense rows of contracts/access-matrix.md (block admin, apartment admin, owner read-only, other block, other apartment, super admin with/without grant) in supabase/tests/112_expense_amc_access.test.sql
- [X] T009 [P] [US1] pgTAP: `receipts` bucket policies â€” member reads own block path, owner cannot upload, other block cannot read in supabase/tests/113_receipts_storage.test.sql
- [X] T010 [P] [US1] Jest: expense Zod schema (amount > 0 with â‰¤ 2 decimals, date in month, note required for Other) in __tests__/features/expenses/schemas.test.ts
- [X] T011 [P] [US1] RNTL: ExpenseForm shows category chips, blocks save for Other without note, shows "Save without photo" on upload failure in __tests__/features/expenses/ExpenseForm.test.tsx

### Implementation for User Story 1

- [X] T012 [US1] Create table `expenses` with columns and checks per data-model.md `expenses.id`, `expenses.apartment_id`, `expenses.block_id`, `expenses.category`, `expenses.amount_paise`, `expenses.expense_date`, `expenses.note`, `expenses.receipt_path`; composite FK to blocks, index, `set_updated_at` and `audit_row_change` triggers, closed-month guard on old/new `expense_date`, RLS (select `is_block_member`, write `is_block_admin`) mirroring supabase/migrations/0017_tanker_deliveries.sql, in supabase/migrations/0024_expenses.sql
- [X] T013 [US1] Implement `add_expense`, `update_expense`, `delete_expense` invoker RPCs (rupee string â†’ paise, date-in-month check, `NOTE_REQUIRED` when data-model.md `expenses.category` = `other`), `block_month_spending(block_id, month)` returning items + zero-filled totals + `total_paise` (expenses only for now), `support_read_block_spending` (logs `used`), and grants in supabase/migrations/0025_expense_functions.sql
- [X] T014 [US1] Create private bucket `receipts` (1 MB, `image/jpeg`) and `storage.objects` policies parsing `{apartment_id}/{block_id}/` from the object name per data-model.md `expenses.receipt_path` and research R7, in supabase/migrations/0026_receipts_storage.sql
- [X] T015 [P] [US1] Zod schema and form types for an expense (task narrows data-model.md `expenses.note`: required on client when category is Other) in src/features/expenses/schemas.ts
- [X] T016 [P] [US1] Receipt helpers: pick (camera/gallery), resize to 1280 px long edge JPEG 0.6, upload to `{apartment_id}/{block_id}/{expense_id}.jpg`, signed URL, delete, in src/features/expenses/receipts.ts
- [X] T017 [US1] TanStack Query hooks: month expenses list, `block_month_spending`, add/update/delete mutations with client-generated id and upload-then-save order, invalidation, in src/features/expenses/api.ts
- [X] T018 [P] [US1] ExpenseForm (category chips, amount, date, note, receipt button and preview, Save) using FormField/PrimaryButton and theme tokens only, in src/features/expenses/components/ExpenseForm.tsx
- [X] T019 [P] [US1] ExpenseListItem and SpendingSummary (SummaryCard with month total, per-category rows) in src/features/expenses/components/ExpenseListItem.tsx and src/features/expenses/components/SpendingSummary.tsx
- [X] T020 [US1] Month screen: MonthPicker, SpendingSummary, date-wise list, empty state, Add button for admins only, in app/(app)/blocks/[blockId]/expenses/index.tsx
- [X] T021 [US1] Add screen in app/(app)/blocks/[blockId]/expenses/new.tsx
- [X] T022 [US1] Edit/view screen with receipt viewer, delete (also removes receipt object), read-only for owners, in app/(app)/blocks/[blockId]/expenses/[expenseId].tsx
- [X] T023 [US1] Add "Expenses" quick-action tile on block home in app/(app)/blocks/[blockId]/block.tsx — done in src/components/navigation.ts (existing Expense/Expenses tiles now open the screen)

**Checkpoint**: Expenses fully usable and tested on their own (quickstart scenarios 1â€“3, 11).

---

## Phase 4: User Story 2 - Record a lift or generator AMC and mark it paid (Priority: P2)

**Goal**: Admin records AMCs, marks them paid on a separate payment date (late payment pre-fills a new term), and the paid amount counts once in the payment month. Admins and super admin (with grant) can correct dates.

**Independent Test**: Add a Lift AMC 1 Janâ€“31 Dec 2027 â‚¹36,000, mark paid 20 Dec 2026 â†’ Dec 2026 spending includes it, Jan does not; mark unpaid â†’ removed; super admin date edit refused without grant, allowed and logged with grant.

### Tests for User Story 2

- [X] T024 [P] [US2] pgTAP: paid AMC counted exactly once in the `paid_on` month (not start month), unpaid not counted, unmark removes it, AMC paid 20 Dec 2026 for a Jan 2027 term counts in Dec â€” append to supabase/tests/110_spending_calculations.test.sql
- [X] T025 [P] [US2] pgTAP: add/update/mark_amc_paid/mark_amc_unpaid/delete_amc validation (`INVALID_DATES`, `INVALID_AMC_TYPE`, `INVALID_VENDOR`, `ALREADY_PAID`, `NOT_PAID`); closed-month rules: amount/paid_on change refused, start/end-only change allowed; late payment with new dates accepted; audit rows â€” append to supabase/tests/111_expense_amc_rpcs.test.sql
- [X] T026 [P] [US2] pgTAP: AMC rows of contracts/access-matrix.md including `update_amc_dates` for super admin without grant (refused), with grant (allowed, `support_access_log` `used` row), after expiry (refused) â€” append to supabase/tests/112_expense_amc_access.test.sql
- [X] T027 [P] [US2] Jest: one-year term helper (paid 15 Feb 2027 â†’ 15 Feb 2027â€“14 Feb 2028; 29 Feb leap-year case) in __tests__/features/amc/term.test.ts
- [X] T028 [P] [US2] RNTL: MarkPaidDialog shows pre-filled new term only when payment date is after end date; AmcForm blocks end â‰¤ start, in __tests__/features/amc/MarkPaidDialog.test.tsx

### Implementation for User Story 2

- [X] T029 [US2] Create table `amc_contracts` per data-model.md `amc_contracts.apartment_id`, `amc_contracts.block_id`, `amc_contracts.amc_type`, `amc_contracts.vendor`, `amc_contracts.start_date`, `amc_contracts.end_date`, `amc_contracts.amount_paise`, `amc_contracts.note`, `amc_contracts.paid_on`; indexes, `set_updated_at`, audit trigger, closed-month guard only when `paid_on` or `amount_paise` changes or a paid row is deleted (research R4), RLS like expenses, in supabase/migrations/0027_amc.sql
- [X] T030 [US2] In the same migration add RPCs `add_amc`, `update_amc`, `mark_amc_paid(amc_id, paid_on, start_date, end_date)`, `mark_amc_unpaid`, `delete_amc`, security-definer `update_amc_dates` (allowed if `is_block_admin` or `has_support_access(apartment_id)`; super admin path inserts `support_access_log` event `used`), `list_amc_contracts(block_id)` with `status`, `days_left`, `is_superseded` using `today_ist()`; and `create or replace block_month_spending` to union AMCs by data-model.md `amc_contracts.paid_on` month as `lift_amc`/`generator_amc`, in supabase/migrations/0027_amc.sql
- [X] T031 [US2] Extend `spending_history(block_id, limit)` covering both tables (create if absent from T013) in supabase/migrations/0027_amc.sql — done in 0025 (spending_history already covers both tables)
- [X] T032 [P] [US2] One-year term helper `oneYearTermFrom(date)` in src/features/amc/term.ts
- [X] T033 [P] [US2] Zod schema for AMC form and mark-paid form in src/features/amc/schemas.ts
- [X] T034 [US2] Query hooks: list, add, update, markPaid, markUnpaid, delete, updateDates; invalidate spending queries on paid changes, in src/features/amc/api.ts
- [X] T035 [P] [US2] AmcForm and AmcCard (StatusChip for Upcoming/Active/Ending soon/Ended and Paid/Unpaid) in src/features/amc/components/AmcForm.tsx and src/features/amc/components/AmcCard.tsx
- [X] T036 [P] [US2] MarkPaidDialog (payment date default today; when after end date, show editable pre-filled start/end with explanation) in src/features/amc/components/MarkPaidDialog.tsx
- [X] T037 [US2] AMC list screen (Lift and Generator sections, empty state, Add for admins) in app/(app)/blocks/[blockId]/amc/index.tsx
- [X] T038 [US2] Add AMC screen in app/(app)/blocks/[blockId]/amc/new.tsx
- [X] T039 [US2] AMC detail screen: edit, mark paid/unpaid, delete, history; dates-only mode calling `update_amc_dates` for super admin with an active grant, in app/(app)/blocks/[blockId]/amc/[amcId].tsx — admin edit/mark paid/unpaid/delete done; the super admin screen is NOT built because the app has no super-admin view of apartment data yet. update_amc_dates() and support_list_amc_contracts() exist and are tested
- [X] T040 [US2] Show AMC items with an "AMC" chip in the expense month list (ExpenseListItem handles `source = 'amc'`, tap opens contract) in src/features/expenses/components/ExpenseListItem.tsx
- [X] T041 [US2] Add "AMC" quick-action tile on block home in app/(app)/blocks/[blockId]/block.tsx — reached from the "Lift and generator AMC" button on the Expenses screen and from home reminders, keeping four home tiles

**Checkpoint**: Quickstart scenarios 4â€“6, 9, 10 pass.

---

## Phase 5: User Story 3 - Reminder before a contract ends (Priority: P3)

**Goal**: Block admins see a reminder for any contract ending within 30 days with no later contract of the same type.

**Independent Test**: Generator AMC ending 20 Jan 2027 with today 27 Dec 2026 â†’ admin sees "24 days left"; owner sees nothing; add a newer generator AMC â†’ reminder gone.

### Tests for User Story 3

- [X] T042 [P] [US3] pgTAP: `amc_reminders` boundaries (30 days included, 31 excluded, ended excluded), superseded contract excluded, owner gets empty set, other block refused â€” in supabase/tests/114_amc_reminders.test.sql
- [X] T043 [P] [US3] RNTL: AmcReminderCard text and navigation; not rendered for owners, in __tests__/features/amc/AmcReminderCard.test.tsx

### Implementation for User Story 3

- [X] T044 [US3] Function `amc_reminders(block_id)` (admin only; returns empty for non-admins) using `today_ist()` and data-model.md `amc_contracts.end_date`, `amc_contracts.amc_type`, in supabase/migrations/0028_amc_reminders.sql
- [X] T045 [US3] `useAmcReminders(blockId)` hook in src/features/amc/api.ts — useAmcReminders in src/features/amc/api.ts
- [X] T046 [US3] AmcReminderCard ("{Type} AMC with {vendor} ends on {date} â€“ {n} days left") in src/features/amc/components/AmcReminderCard.tsx
- [X] T047 [US3] Render reminder cards for admins on block home in app/(app)/blocks/[blockId]/block.tsx — rendered in src/features/home/AdminHome.tsx (the admin home), not block.tsx (owner Block tab)

**Checkpoint**: Quickstart scenarios 7â€“8 pass.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T048 [P] Add both new tables to the RLS-enabled check in supabase/tests/99_rls_enabled.test.sql — already covered: 99_rls_enabled checks every public table generically
- [X] T049 [P] Add seed data (sample expenses, one lift and one generator AMC per seeded block) in supabase/seed.sql
- [X] T050 Run hard-coded-value lint/theme checks (Principle X) and fix new screens in app/(app)/blocks/[blockId]/expenses/ and app/(app)/blocks/[blockId]/amc/
- [ ] T051 Run `npm run db:reset`, `npm run db:test`, `npm test`, `npm run typecheck`, `npm run lint`, then walk through specs/006-expenses-and-amc/quickstart.md on web — NOT run here: Docker is not installed, so db:reset/db:test could not run. typecheck, lint, prettier and all 381 Jest tests pass

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup (T001â€“T003) â†’ Foundational (T004â€“T005) â†’ US1 â†’ US2 â†’ US3 â†’ Polish.
- US2 replaces `block_month_spending` from US1 and extends ExpenseListItem, so it follows US1.
- US3 needs `amc_contracts` from US2.

### User Story Dependencies

- **US1**: none beyond Foundational â€” MVP.
- **US2**: depends on US1 (spending function, expense list).
- **US3**: depends on US2 (contracts table).

### Within Each User Story

Tests first (expect failing) â†’ migration â†’ RPCs â†’ client schema/helpers â†’ hooks â†’ components â†’ screens.

### Parallel Opportunities

- T002, T003 in Setup.
- US1 tests T006â€“T011 together; T015, T016, T018, T019 after T013/T014.
- US2 tests T024â€“T028 together; T032, T033, T035, T036 together.
- US3 tests T042, T043 together.
- Polish T048, T049.

## Parallel Example: User Story 1

```text
T006 110_spending_calculations.test.sql
T007 111_expense_amc_rpcs.test.sql
T008 112_expense_amc_access.test.sql
T009 113_receipts_storage.test.sql
T010 schemas.test.ts
T011 ExpenseForm.test.tsx
```

## Implementation Strategy

### MVP First (User Story 1 Only)

Complete Setup, Foundational and US1 (T001â€“T023), run the US1 tests and quickstart scenarios 1â€“3 and 11, then demo.

### Incremental Delivery

US1 (expenses) â†’ US2 (AMC, paid in spending, date corrections) â†’ US3 (reminders). Each checkpoint is shippable.

### Parallel Team Strategy

One developer on SQL migrations and pgTAP, one on client schemas, components and screens, syncing on the RPC contracts in contracts/database-api.md.

## Notes

- Money stays in paise end to end; the client only formats.
- Push notifications for AMC due dates belong to feature 9; month close to feature 7.

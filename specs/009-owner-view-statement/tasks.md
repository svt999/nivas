# Tasks: Owner View and Monthly Statement

**Input**: Design documents from `/specs/009-owner-view-statement/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included — constitution Principle IX requires database tests for access/privacy and unit/component tests for calculations and key screens.

**Note on migrations**: the plan lists two migrations. Tasks split `0038` by story so each story can ship alone: `0038_owner_bills`, `0039_owner_accounts`, `0040_owner_payment_history`, `0041_owner_statement`.

**Implementation notes** (build differs from the design docs):

- `owner_block_bills` also returns `own_flat_id` (the flat id only for the caller's own flats, null for others) so the statement button knows which flat to ask for. Other flats' ids are never returned.
- T004: reused the existing `MonthPicker` from src/features/tankers/components instead of a new shared one.
- T002 test files: owner component tests are in one file, __tests__/features/owner/OwnerComponents.test.tsx; owner home tests were added to __tests__/features/home/Home.test.tsx.
- The Block tab now defaults to the previous month (the billing month), same as the Bills tab.
- T034: seed adds a second block A flat (A-104, owner Meena Rao) with a meter; bills appear once the admin enters readings and generates them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story (US1–US5)

---

## Phase 1: Setup

- [X] T001 Install `jspdf` (npm) and `expo-print` (`node node_modules\expo\bin\cli install expo-print`); confirm both in package.json
- [X] T002 [P] Create folders `src/features/owner/components/` and `__tests__/features/owner/`

## Phase 2: Foundational

- [X] T003 Add `PDF_PAID_PLAN` message to src/lib/errors.ts per contracts/database-api.md
- [X] T004 [P] Add a reusable `MonthPicker` (previous/next month, label "Nov 2026", large tap targets) in src/components/MonthPicker.tsx if no shared one exists; otherwise reuse the existing month control from the dashboard screen

**Checkpoint**: Shared pieces ready.

---

## Phase 3: User Story 1 – Owner home shows what I owe and lets me pay (P1) 🎯 MVP

**Goal**: Owner home shows, per owned flat, the latest bill, due, status and Pay via UPI.

**Independent Test**: Sign in as a block A owner with an unpaid November bill → home shows total, due, "Unpaid" and Pay via UPI; after the admin verifies full payment, home shows Paid and no Pay button.

### Tests

- [X] T005 [P] [US1] Jest test for OwnerHome bill card states (unpaid, waiting, partly paid, paid, no bill yet) in __tests__/features/owner/OwnerHome.test.tsx

### Implementation

- [X] T006 [US1] Update src/features/home/OwnerHome.tsx to load `my_bill_payments` (existing hook in src/features/payments/api.ts) for the selected block and render `BillPaymentCard` per owned flat's latest bill above the tiles; empty state "No bill yet"
- [X] T007 [US1] Update __tests__/features/home/Home.test.tsx for the new owner home layout

**Checkpoint**: Owner can see what they owe and pay within 2 taps (SC-001).

---

## Phase 4: User Story 2 – Every flat's bill for a month (P1)

**Goal**: Owners see every flat's bill for a chosen month, without names or contacts.

**Independent Test**: As a block A owner pick November → one row per billed flat (flat number, litres + KL, water, maintenance, total), own flat first; block B owner gets refused.

### Tests

- [X] T008 [P] [US2] pgTAP: owner and admin of block A get all November rows; returned columns are exactly those in data-model.md `OwnerBillRow`; no owner name/phone/email; block B member and other-apartment member get `42501`, in supabase/tests/140_owner_bills.test.sql
- [X] T009 [P] [US2] Jest test for OwnerBillsList (own flat highlighted first, litres + KL formatting, open/closed label) in __tests__/features/owner/OwnerBillsList.test.tsx

### Implementation

- [X] T010 [US2] Migration supabase/migrations/0038_owner_bills.sql: `owner_block_bills(p_block_id uuid, p_month date)` SECURITY DEFINER, `is_block_member` check, returns data-model.md `OwnerBillRow.flat_number`, `OwnerBillRow.is_mine`, `OwnerBillRow.litres_used`, `OwnerBillRow.water_charge_paise`, `OwnerBillRow.fixed_maintenance_paise`, `OwnerBillRow.total_paise` sorted by is_mine desc, flat number; grant execute to authenticated
- [X] T011 [P] [US2] Add `OwnerBillRow` type, `ownerKeys` and `useOwnerBlockBills(blockId, month)` in src/features/owner/api.ts
- [X] T012 [P] [US2] Create src/features/owner/components/OwnerBillsList.tsx (DetailCard rows; formatLitres + formatKl; formatPaise)
- [X] T013 [US2] Update app/(app)/blocks/[blockId]/billing/bills.tsx: owner branch shows MonthPicker, open/closed label (FR-011) and OwnerBillsList; admin branch unchanged

**Checkpoint**: US1 + US2 = owner MVP.

---

## Phase 5: User Story 3 – Block accounts for a month (P2)

**Goal**: Owners see collected, spent, balance, tankers, expenses and AMC status for a month.

**Independent Test**: As a block A owner pick November → collected, spent and closing balance equal the admin dashboard; tanker entries by date; expenses with receipts; AMC chips; no unpaid list or adjustment reasons.

### Tests

- [X] T014 [P] [US3] pgTAP: `owner_block_accounts` equals `month_summary_any` for the shared keys; has no `unpaid_flats`, `pending_paise`, `closed_by_email` keys; closed month returns snapshot; block B and other-apartment members refused; owner cannot call `list_adjustments`, in supabase/tests/141_owner_accounts.test.sql
- [X] T015 [P] [US3] Jest test for BlockAccounts (balance "Not available yet" when not started; spending categories; AMC status chip mapping) in __tests__/features/owner/BlockAccounts.test.tsx

### Implementation

- [X] T016 [US3] Migration supabase/migrations/0039_owner_accounts.sql: `owner_block_accounts(p_block_id uuid, p_month date)` SECURITY DEFINER, member check, returns `month_summary_any(...) - 'unpaid_flats' - 'pending_paise' - 'closed_by_email'` per data-model.md `OwnerAccounts`
- [X] T017 [US3] Add `OwnerAccounts` type and `useOwnerBlockAccounts`, plus reuse hooks for month tanker deliveries, month spending items and AMC list (import existing hooks from src/features/tankers, src/features/expenses) in src/features/owner/api.ts
- [X] T018 [P] [US3] Create src/features/owner/components/TankerEntriesCard.tsx (count, avg rate, cost per KL, entries by date: date, count × rate, capacity)
- [X] T019 [P] [US3] Create src/features/owner/components/BlockAccounts.tsx (closing balance SummaryCard, money card, spending by category, expenses list with receipt link, AMC status list)
- [X] T020 [US3] Replace content of app/(app)/blocks/[blockId]/block.tsx with MonthPicker + BlockAccounts + TankerEntriesCard (owners and admins)

---

## Phase 6: User Story 4 – My payment history (P2)

**Goal**: Owners see their own payments across months.

**Independent Test**: Owner with a verified and a rejected payment opens Pay → My payments → both listed newest first, rejected one shows its reason; another owner's payments never appear.

### Tests

- [X] T021 [P] [US4] pgTAP: owner sees only own flats' payments (other flat's payment in same block absent); admin without flats gets zero rows; block B member refused, in supabase/tests/142_owner_payment_history.test.sql
- [X] T022 [P] [US4] Jest test for PaymentHistoryList (status chips, reason shown for rejected, cash vs UPI) in __tests__/features/owner/PaymentHistoryList.test.tsx

### Implementation

- [X] T023 [US4] Migration supabase/migrations/0040_owner_payment_history.sql: `my_payment_history(p_block_id uuid)` SECURITY DEFINER returning data-model.md `PaymentHistoryRow.id`, `PaymentHistoryRow.flat_number`, `PaymentHistoryRow.billing_month`, `PaymentHistoryRow.paid_on`, `PaymentHistoryRow.method`, `PaymentHistoryRow.amount_paise`, `PaymentHistoryRow.upi_ref`, `PaymentHistoryRow.status`, `PaymentHistoryRow.reason`; only flats where `is_flat_owner`; newest first; limit 200
- [X] T024 [P] [US4] Add `PaymentHistoryRow` type and `useMyPaymentHistory` in src/features/owner/api.ts
- [X] T025 [P] [US4] Create src/features/owner/components/PaymentHistoryList.tsx
- [X] T026 [US4] Create app/(app)/blocks/[blockId]/pay/history.tsx and add a "My payments" link on app/(app)/blocks/[blockId]/pay/index.tsx

---

## Phase 7: User Story 5 – Monthly statement PDF (P3)

**Goal**: Owner downloads a PDF statement for their flat and month (paid plan).

**Independent Test**: Paid apartment owner taps Download statement for November → PDF `A-101-2026-11-statement.pdf` with bill, payments, due and block summary; free apartment owner sees the paid-plan message.

### Tests

- [X] T027 [P] [US5] pgTAP: owner gets statement for own flat with correct due and `can_download` per plan; other flat in same block refused; `NOT_FOUND` when no bill, in supabase/tests/143_owner_statement.test.sql
- [X] T028 [P] [US5] Jest unit tests for statement.ts (sections, "Rs 3,100.00" Indian grouping, open-month note) and pdf.ts file name in __tests__/features/owner/statement.test.ts

### Implementation

- [X] T029 [US5] Migration supabase/migrations/0041_owner_statement.sql: `my_statement(p_flat_id uuid, p_month date)` SECURITY DEFINER, `is_flat_owner` check, returns data-model.md `Statement.apartment_name`, `Statement.block_name`, `Statement.flat_number`, `Statement.month`, `Statement.bill`, `Statement.payments`, `Statement.verified_paise`, `Statement.due_paise`, `Statement.status`, `Statement.accounts`, `Statement.is_closed`, `Statement.generated_at`, `Statement.can_download`
- [X] T030 [P] [US5] Add `Statement` type and `useMyStatement` (fetch on demand) in src/features/owner/api.ts
- [X] T031 [P] [US5] Create src/features/owner/statement.ts: pure `statementSections(statement)` → titled sections of label/value lines; `rupeesText(paise)` → "Rs 3,100.00"
- [X] T032 [US5] Create src/features/owner/pdf.ts: `statementFileName`, `buildStatementPdf` (jsPDF A4), `shareStatement` (web: `navigator.share({files})` when supported else `doc.save`; native: HTML from sections → expo-print `printToFileAsync` → expo-sharing)
- [X] T033 [US5] Add "Download statement" to own flat cards in src/features/owner/components/OwnerBillsList.tsx; free plan shows `PDF_PAID_PLAN` message; loading and error states

---

## Phase 8: Polish & Cross-Cutting

- [X] T034 [P] Add seed bills/payments for a second block A owner flat in supabase/seed.sql so quickstart scenarios show multiple rows
- [X] T035 Run `npx prettier --write src __tests__ app`, `npx tsc --noEmit`, `npx eslint .`, `npx jest`
- [ ] T036 Run `npm run db:reset` and `npm run db:test` (needs Docker), then quickstart.md in a phone-sized browser

---

## Dependencies

- Setup → Foundational → stories.
- US1 depends only on feature 007 (existing). US2 independent. US3 independent (needs feature 008). US4 independent. US5 needs US2 (button lives on OwnerBillsList) and reuses US3's accounts shape.
- Within each story: tests → migration → api → components → screen.

## Parallel examples

- US2: T008, T009 together; then T011 and T012 together after T010.
- US3: T014, T015 together; T018 and T019 together.
- US5: T027, T028 together; T030 and T031 together.

## Implementation strategy

1. MVP: Phases 1–4 (US1 + US2) — owners see what they owe and every flat's bill.
2. Add US3 (block transparency), then US4, then US5.
3. Finish with Phase 8; T036 waits for a machine with Docker.

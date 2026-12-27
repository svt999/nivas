# Tasks: Block Dashboard, Balance and Month Close

**Input**: Design documents from `/specs/008-dashboard-month-close/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required by constitution Principle IX — included per story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 dashboard · US2 balance carry-forward · US3 month close · US4 adjustments · US5 report and Excel export

## Path Conventions

Single Expo project: `app/`, `src/`, `__tests__/`; backend in `supabase/migrations/` and `supabase/tests/`.

**Migration note**: the three tables and the `month_is_closed()` replacement live in 0034 (foundational) because the summary, balance and lock all read them. Story functions follow plan.md: 0035 summary (US1, US2), 0036 starting balance, close and adjustments (US2–US4), 0037 report (US5).

---

**Implementation notes (differences from the plan)**:
- `block_month_summary` returns one JSON object (not a typed row) so the same value is stored as the close snapshot; the app types it as `MonthSummary`.
- `block_month_report` returns one row per month, each carrying `can_export`.
- The dashboard opens on the previous month (the billing month) by default; the admin home has a "Month dashboard" row.
- Jest tests were combined into `__tests__/features/dashboard/logic.test.ts` and `DashboardComponents.test.tsx`.
- pgTAP files 130–133 are written but not run (no Docker) — see T038.

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Install SheetJS `xlsx` 0.20.x from the SheetJS CDN tarball and `expo-sharing` / `expo-file-system` via `node node_modules\expo\bin\cli install` (research R6); record versions in package.json
- [X] T002 [P] Add error codes NO_STARTING_BALANCE, BEFORE_START, PREVIOUS_OPEN, ALREADY_CLOSED, FUTURE_MONTH and the PAID_PLAN_REQUIRED message (contracts/database-api.md) to src/lib/errors.ts

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T003 Create tables per data-model.md `block_balance_starts.block_id`, `block_balance_starts.apartment_id`, `block_balance_starts.start_month`, `block_balance_starts.opening_paise`; `month_closes.block_id`, `month_closes.month`, `month_closes.apartment_id`, `month_closes.snapshot`, `month_closes.closed_by`, `month_closes.closed_at`; `balance_adjustments.id`, `balance_adjustments.apartment_id`, `balance_adjustments.block_id`, `balance_adjustments.entry_month`, `balance_adjustments.amount_paise`, `balance_adjustments.reason`, `balance_adjustments.corrects_month`; audit triggers; refuse update/delete on month_closes; closed-month guard on balance_adjustments; RLS (admin select only, writes revoked); replace `month_is_closed()` with a SECURITY DEFINER lookup in month_closes (research R3); in supabase/migrations/0034_balance_and_close.sql
- [X] T004 [P] Dashboard query keys and shared types (MonthSummary, ReportRow, Adjustment) in src/features/dashboard/api.ts

**Checkpoint**: lock hook live (nothing closed yet, so behaviour unchanged).

---

## Phase 3: User Story 1 - Admin sees the month at a glance (Priority: P1) 🎯 MVP

**Goal**: One screen with every month figure, calculated in the database.

**Independent Test**: November data → every figure matches spec US1 hand calculations; owner refused.

### Tests for User Story 1

- [X] T005 [P] [US1] pgTAP: billed, collected (by paid_on, any bill), pending and unpaid flats (overpay → 0), spent by category incl. tankers, tanker count / avg / cost per KL (– when 0 tankers), water delivered/used/difference/% (negative case), in supabase/tests/130_month_summary.test.sql
- [X] T006 [P] [US1] pgTAP: summary refused for owner, other block admin, other apartment, super admin without grant; support read with grant logs `used`; in supabase/tests/133_dashboard_access.test.sql
- [X] T007 [P] [US1] RNTL: MonthDashboard renders figures from a summary (Indian formatting, "–" for no tankers, water over-use wording), UnpaidFlatsCard list, in __tests__/features/dashboard/MonthDashboard.test.tsx

### Implementation for User Story 1

- [X] T008 [US1] `block_month_summary(block, month)` composing tanker_month_summary, block_month_spending_totals and bill_payment_state (research R1, R8; data-model.md § Month summary), returning snapshot for closed months, and `support_read_block_summary`, in supabase/migrations/0035_month_summary.sql
- [X] T009 [US1] useMonthSummary hook in src/features/dashboard/api.ts
- [X] T010 [P] [US1] MonthDashboard, UnpaidFlatsCard and WaterBalanceCard in src/features/dashboard/components/MonthDashboard.tsx, src/features/dashboard/components/UnpaidFlatsCard.tsx, src/features/dashboard/components/WaterBalanceCard.tsx
- [X] T011 [US1] Screen app/(app)/blocks/[blockId]/dashboard.tsx (MonthPicker, admin-only) and link from the admin home summary card in src/features/home/AdminHome.tsx; update __tests__/features/home/Home.test.tsx

**Checkpoint**: quickstart scenario 2, 10.

---

## Phase 4: User Story 2 - Balance carries forward (Priority: P1)

**Goal**: Starting balance once; closing = opening + collected − spent + adjustments; next opening = previous closing.

**Independent Test**: Start ₹10,000 in October → October closing equals November opening; empty months carry through.

- [X] T012 [P] [US2] pgTAP: starting balance (negative allowed, change refused when start month closed), opening/closing chain across 3 months incl. an empty month, balances null before start month, in supabase/tests/131_balance_and_adjustments.test.sql (balance section)
- [X] T013 [US2] `block_opening_balance` (research R2) and opening/closing in `block_month_summary`, in supabase/migrations/0035_month_summary.sql
- [X] T014 [US2] `set_starting_balance`, `block_starting_balance` in supabase/migrations/0036_close_month.sql (per data-model.md `block_balance_starts.start_month`, `block_balance_starts.opening_paise`)
- [X] T015 [P] [US2] Starting balance Zod schema (signed rupees, month YYYY-MM) in src/features/dashboard/schemas.ts and StartingBalanceForm in src/features/dashboard/components/StartingBalanceForm.tsx
- [X] T016 [US2] useStartingBalance / useSetStartingBalance hooks in src/features/dashboard/api.ts; show the form on the dashboard when no starting balance in app/(app)/blocks/[blockId]/dashboard.tsx
- [X] T017 [P] [US2] Jest: schema accepts −500 and 0, refuses 3 decimals; form submits, in __tests__/features/dashboard/StartingBalance.test.tsx

**Checkpoint**: quickstart scenarios 1, 3.

---

## Phase 5: User Story 3 - Admin closes a month (Priority: P1)

**Goal**: Close in order with warnings; snapshot saved; everything dated in the month locked.

**Independent Test**: Close October; all seven kinds of October writes refused; snapshot unchanged after later writes.

- [X] T018 [P] [US3] pgTAP: close blockers (NO_STARTING_BALANCE, BEFORE_START, PREVIOUS_OPEN, ALREADY_CLOSED, FUTURE_MONTH), preview warnings, snapshot equals summary, month_closes cannot be updated/deleted, owner cannot close, in supabase/tests/132_month_close_lock.test.sql (close section)
- [X] T019 [P] [US3] pgTAP: after real close, refused writes for tanker, reading, bill regeneration, expense, AMC paid_on, payment verify/undo/cash and adjustment dated in the closed month; allowed in the next month, in supabase/tests/132_month_close_lock.test.sql (lock section)
- [X] T020 [US3] `close_month_preview`, `close_month` (row lock on block_balance_starts, snapshot from block_month_summary) in supabase/migrations/0036_close_month.sql (research R4)
- [X] T021 [US3] useClosePreview / useCloseMonth hooks in src/features/dashboard/api.ts
- [X] T022 [P] [US3] CloseMonthDialog (figures, warnings, blocker text, confirm) in src/features/dashboard/components/CloseMonthDialog.tsx
- [X] T023 [US3] Closed chip "Closed on … by …" and Close month button on app/(app)/blocks/[blockId]/dashboard.tsx
- [X] T024 [P] [US3] RNTL: dialog shows warnings, disables confirm with a blocker, confirms otherwise, in __tests__/features/dashboard/CloseMonthDialog.test.tsx

**Checkpoint**: quickstart scenarios 4–6.

---

## Phase 6: User Story 4 - Corrections as adjustment entries (Priority: P2)

**Goal**: Signed adjustments with reason in open months change the balance only.

**Independent Test**: −₹500 in December referring to closed November → December closing −₹500; November unchanged.

- [X] T025 [P] [US4] pgTAP: add/update/delete rules (≠ 0, reason, corrects_month before entry month, closed entry month refused), effect on closing only, owner refused, in supabase/tests/131_balance_and_adjustments.test.sql (adjustments section)
- [X] T026 [US4] `add_adjustment`, `update_adjustment`, `delete_adjustment`, `list_adjustments` in supabase/migrations/0036_close_month.sql (per data-model.md `balance_adjustments.amount_paise`, `balance_adjustments.reason`, `balance_adjustments.corrects_month`, `balance_adjustments.entry_month`)
- [X] T027 [P] [US4] Adjustment Zod schema in src/features/dashboard/schemas.ts and AdjustmentDialog in src/features/dashboard/components/AdjustmentDialog.tsx
- [X] T028 [US4] Adjustment hooks in src/features/dashboard/api.ts; Adjustments list with Add/Edit/Delete on app/(app)/blocks/[blockId]/dashboard.tsx
- [X] T029 [P] [US4] RNTL: AdjustmentDialog validation (0 refused, reason required, negative accepted), in __tests__/features/dashboard/AdjustmentDialog.test.tsx

**Checkpoint**: quickstart scenario 7.

---

## Phase 7: User Story 5 - Report and Excel export (Priority: P3)

**Goal**: Month-by-month table and .xlsx export for paid plans.

**Independent Test**: Six months of data → rows match dashboards; export on paid, explanation on free.

- [X] T030 [P] [US5] pgTAP: report rows equal block_month_summary per month, closed months from snapshot, range validation (from > to, > 60 months), `can_export` by plan, owner refused, in supabase/tests/130_month_summary.test.sql (report section)
- [X] T031 [US5] `block_month_report(block, from, to)` with `can_export` in supabase/migrations/0037_month_report.sql (research R7)
- [X] T032 [US5] useMonthReport hook in src/features/dashboard/api.ts
- [X] T033 [P] [US5] `reportToRows` (paise → rupee numbers by string conversion) and `exportReport` (web download via XLSX.writeFile; native write base64 + expo-sharing) in src/features/dashboard/excel.ts
- [X] T034 [US5] Replace the placeholder app/(app)/reports.tsx with the report (from/to months, rows, totals row, Export or paid-plan message, tap row → dashboard)
- [X] T035 [P] [US5] Jest: reportToRows exact rupee values (e.g. 133043 → 1330.43, negative balances), totals; report screen shows paid-plan message on free, in __tests__/features/dashboard/Report.test.tsx

**Checkpoint**: quickstart scenarios 8, 9.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T036 [P] Seed a starting balance for block A in supabase/seed.sql
- [X] T037 Run `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check src __tests__ app`, `npx jest`
- [ ] T038 Run `npm run db:reset` and `npm run db:test` (needs Docker); walk through specs/008-dashboard-month-close/quickstart.md in a phone-sized browser

---

## Dependencies & Execution Order

- Setup (T001–T002) → Foundational (T003–T004) → US1 → US2 → US3 → US4 → US5 → Polish.
- **US1** needs only the foundational tables (balances show "Not set").
- **US2** extends US1's summary.
- **US3** needs US2 (starting balance, close order) and snapshots the US1 summary.
- **US4** needs foundational tables; its closed-month test needs US3. Can be built alongside US3.
- **US5** needs US1–US2 (summary with balances).

### Parallel Opportunities

- T002 with T001; T004 with T003.
- US1: T005, T006, T007 together; T010 with T009.
- US3: T018, T019, T022, T024 together.
- US4 alongside US3 by another person (different functions in 0036 must be merged in order).
- US5: T030, T033, T035 together.

## Parallel Example: User Story 1

```text
T005 130_month_summary.test.sql
T006 133_dashboard_access.test.sql
T007 MonthDashboard.test.tsx
```

## Implementation Strategy

### MVP First

US1–US3 (T001–T024): the admin sees correct figures, balances carry forward, and months can be closed — this also switches on the closed-month lock for features 004–007.

### Incremental Delivery

Then US4 (adjustments) and US5 (report and export). Each checkpoint maps to quickstart scenarios.

## Notes

- No client money maths: the client only formats paise; Excel rupee numbers come from string conversion of paise.
- Re-opening a closed month is out of scope (spec FR-013).

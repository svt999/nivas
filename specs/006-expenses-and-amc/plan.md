# Implementation Plan: Expenses and AMC

**Branch**: `006-expenses-and-amc` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-expenses-and-amc/spec.md`, including the 2026-12-27 clarifications (payment date separate from start date, late-payment term, date corrections by admins and super admin).

## Summary

The block admin records block expenses (6 categories, optional receipt photo) and lift/generator AMCs, marks AMCs paid on a payment date, and sees a reminder when a contract ends within 30 days.

Technical approach, extending features 001–004:
- **Two tables**, `expenses` and `amc_contracts`, each with `apartment_id`/`block_id`, money in whole paise ([R1](./research.md#r1-storage-units-and-exactness)).
- **A paid AMC is never copied into expenses.** `block_month_spending()` unions expenses with AMCs by `paid_on` month, so it counts exactly once and disappears when unmarked ([R2](./research.md#r2-two-tables-one-spending-view)).
- **Late payment**: if `paid_on` is after `end_date`, the mark-paid dialog pre-fills a new one-year term from the payment date ([R3](./research.md#r3-payment-date-vs-contract-dates-late-payment)).
- **Closed months** enforced by triggers through the existing `month_is_closed()`; AMC start/end-only edits are exempt ([R4](./research.md#r4-closed-month-enforcement)).
- **Super admin date corrections** only via `update_amc_dates()` under an active support grant, logged ([R5](./research.md#r5-super-admin-date-corrections)).
- **Status and reminders** computed in SQL with India time ([R6](./research.md#r6-contract-status-and-reminders)).
- **Receipts** in a private `receipts` bucket, resized on the device before upload, block-scoped storage policies ([R7](./research.md#r7-receipt-photos)).

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 58 (React Native 0.88, React 19); SQL (PostgreSQL / Supabase)

**Primary Dependencies**: Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2. **New**: `expo-image-picker`, `expo-image-manipulator` (free Expo modules, web-compatible).

**Storage**: Supabase PostgreSQL with RLS; Supabase Storage private bucket `receipts` (first use of Storage in the project).

**Testing**: pgTAP via `supabase test db` (spending totals, constraints, closed month, RLS, storage policies, super admin grant, audit); Jest + RNTL (schemas, date pre-fill helper, forms, reminder card).

**Target Platform**: Web PWA first (Cloudflare Pages), Android/iOS later from the same code.

**Project Type**: Mobile + web app on a Backend-as-a-Service (single Expo project + `supabase/`).

**Performance Goals**: Month list and totals load < 2 s on 4G; expense with photo saved < 1 min (SC-001); photo ≤ ~250 KB after resize.

**Constraints**: Zero cost; Supabase Free 1 GB storage; integer-paise money; no floating point.

**Scale/Scope**: ~10–40 expenses and 2–4 contracts per block per year; 6 screens (+ home card), ~14 database functions, 2 tables, 1 bucket.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo app; Storage on free plan; image packages free and web-compatible | ✅ | ✅ |
| II. Simplicity | Add expense in 3 steps; category chips; late-payment dates pre-filled; reminder on home | ✅ | ✅ |
| III. Tenancy | Rows and receipts belong to one block; admins write, owners read | ✅ | ✅ |
| IV. DB-enforced access | RLS on both tables and `storage.objects`; composite FK; pgTAP per [access matrix](./contracts/access-matrix.md) | ✅ | ✅ |
| V. Super admin | No table policy; date correction and totals only via security-definer functions requiring `has_support_access()`, logged ([R5](./research.md#r5-super-admin-date-corrections)) | ✅ | ✅ |
| VI. Server-side money | Totals summed in SQL from paise; client only formats | ✅ | ✅ |
| VII. Units/meters | Not touched | ✅ | ✅ |
| VIII. Closed months, audit | Triggers via `month_is_closed()`; audit triggers on both tables; start/end-only AMC edits exempt because they change no month's money | ✅ | ✅ |
| IX. Tests | pgTAP for totals, AMC counted once, unmark, closed month, every access-matrix cell, storage, super admin with/without grant; Jest/RNTL for forms | ✅ | ✅ |
| X. UI design system | Screens use theme tokens and shared components (`SummaryCard`, `StatusChip`, `QuickActionTiles`, `FormField`); no hard-coded values | ✅ | ✅ |

Gate result: **PASS**. The user asked for always-on platform-admin edits; this was narrowed to grant-only to stay within Principle V (recorded in spec clarifications), so no violation needs justifying.

## Project Structure

### Documentation (this feature)

```text
specs/006-expenses-and-amc/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── database-api.md
│   ├── access-matrix.md
│   └── screens.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
app/(app)/blocks/[blockId]/
├── expenses/index.tsx            # month picker, totals by category, date-wise list
├── expenses/new.tsx
├── expenses/[expenseId].tsx      # edit, delete, receipt, history
├── amc/index.tsx                 # contracts with status chips
├── amc/new.tsx
├── amc/[amcId].tsx               # edit, mark paid/unpaid, delete; dates-only for super admin
└── block.tsx                     # existing: add reminder card + Expenses/AMC tiles

src/features/expenses/
├── api.ts  schemas.ts  categories.ts  receipts.ts (pick, resize, upload, signed URL)
└── components/ExpenseForm.tsx  ExpenseListItem.tsx  SpendingSummary.tsx

src/features/amc/
├── api.ts  schemas.ts  term.ts (one-year term pre-fill)
└── components/AmcForm.tsx  AmcCard.tsx  MarkPaidDialog.tsx  AmcReminderCard.tsx

src/features/tankers/components/MonthPicker.tsx   # reused
src/lib/errors.ts                                 # new error codes

supabase/migrations/
├── 0024_expenses_amc.sql         # tables, constraints, RLS, closed-month and audit triggers
├── 0025_expense_amc_functions.sql# RPCs, spending, list/status, reminders, history, support fns
└── 0026_receipts_storage.sql     # bucket + storage.objects policies

supabase/tests/
├── 110_spending_calculations.test.sql
├── 111_expense_amc_rpcs.test.sql
├── 112_expense_amc_access.test.sql
└── 113_receipts_storage.test.sql

__tests__/features/expenses/ , __tests__/features/amc/
```

**Structure Decision**: Same single Expo project and `supabase/` folder; two feature folders mirror `src/features/tankers/`. `MonthPicker` is reused from tankers (move to `src/components/` if a lint rule forbids cross-feature imports).

## Complexity Tracking

No constitution violations. One new capability (Supabase Storage) and two Expo packages, justified by FR-015 (receipt photos) and the free-plan storage limit.

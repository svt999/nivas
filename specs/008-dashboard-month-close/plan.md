# Implementation Plan: Block Dashboard, Balance and Month Close

**Branch**: `008-dashboard-month-close` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-dashboard-month-close/spec.md`

## Summary

Add a per-block monthly dashboard (billed, collected, pending with unpaid flats, spent by category including tankers, tanker figures, water delivered vs used, opening/closing balance), a starting balance, month close with a saved snapshot, adjustment entries for corrections, and a month-by-month report with Excel export (paid plan).

Approach: every figure is computed in PostgreSQL from existing tables using whole paise (`block_month_summary`), reusing `tanker_month_summary`, `block_month_spending_totals` and `bill_payment_state`. The existing `month_is_closed()` hook (0017, a stub returning false) is replaced with a lookup in a new `month_closes` table, which switches on the closed-month guards already present on readings, bills, tankers, expenses, AMCs and payments. Balances use the last closed snapshot plus the net of the open months after it (research R2). The report screen fills the existing Reports tab placeholder; Excel is generated on the device with SheetJS and downloaded in the browser (research R6).

## Technical Context

**Language/Version**: TypeScript 5 (strict), SQL / PL/pgSQL (PostgreSQL 15 on Supabase)

**Primary Dependencies**: Expo SDK 58, Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod 4, supabase-js. New: SheetJS `xlsx` 0.20.x (from the official SheetJS CDN tarball, Apache-2.0), `expo-sharing` and `expo-file-system` for the later native export path.

**Storage**: Supabase PostgreSQL. New tables `block_balance_starts`, `month_closes`, `balance_adjustments`. No new Storage buckets.

**Testing**: pgTAP (`supabase test db`), Jest + React Native Testing Library.

**Target Platform**: Web first (installable PWA in mobile browsers); Android/iOS later from the same code.

**Project Type**: Mobile + web app (single Expo project) with Supabase backend.

**Performance Goals**: Dashboard for one month loads in one RPC call (< 1 s for a 30-flat block); 12-month report in one call.

**Constraints**: Free plans only; money in whole paise, rounded once at the end; nothing native-only (export must work in a browser).

**Scale/Scope**: Up to ~100 flats per block, ~5 years of months; 3 new screens (dashboard, close/adjustments inside it, report), 4 migrations.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Single codebase, zero cost | Same Expo code; SheetJS runs in the browser; no paid services. | ✅ |
| II. Simplicity | One dashboard screen with plain labels; Close month is one confirm dialog; warnings in words. | ✅ |
| III. Tenancy | New tables carry `apartment_id` and `block_id` with composite FKs to `blocks`. | ✅ |
| IV. Database-enforced access | RLS on all new tables; summary/report/close RPCs check `is_block_admin`; closed months enforced by triggers via `month_is_closed`. | ✅ |
| V. Privacy-gated super admin | Super admin reads only via `support_read_block_summary` with an active grant, logged as `used`. | ✅ |
| VI. Server-side money | All totals, pending, balances and averages in SQL from paise; client only formats. | ✅ |
| VII. Units | Water in whole litres, shown as KL; money in paise. | ✅ |
| VIII. Immutable closed months, audit | `month_closes` rows can't be updated/deleted; snapshot saved at close; adjustments instead of edits; audit triggers on all new tables. | ✅ |
| IX. Test-backed | pgTAP for figures, balances, close order, lock across all seven data kinds, isolation; Jest for screens and export. | ✅ |
| X. Design system | Theme tokens and shared components (SummaryCard, DetailCard, IconRow, StatusChip, MonthPicker). | ✅ |

Post-design re-check: still all ✅.

## Project Structure

### Documentation (this feature)

```text
specs/008-dashboard-month-close/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── database-api.md
│   ├── access-matrix.md
│   └── screens.md
└── tasks.md             # /speckit.tasks
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0034_balance_and_close.sql     # block_balance_starts, month_closes, balance_adjustments, month_is_closed() replacement
├── 0035_month_summary.sql         # block_month_summary, block_opening_balance, unpaid flats, support read
├── 0036_close_month.sql           # set_starting_balance, close_month (checks + snapshot), adjustments RPCs
└── 0037_month_report.sql          # block_month_report(from, to), apartment plan flag
supabase/tests/
├── 130_month_summary.test.sql
├── 131_balance_and_adjustments.test.sql
├── 132_month_close_lock.test.sql
└── 133_dashboard_access.test.sql

src/features/dashboard/
├── api.ts                         # hooks for summary, report, close, adjustments, starting balance
├── schemas.ts                     # adjustment + starting balance forms
├── excel.ts                       # rows → .xlsx (SheetJS), browser download / native share
└── components/
    ├── MonthDashboard.tsx         # figures cards
    ├── UnpaidFlatsCard.tsx
    ├── WaterBalanceCard.tsx
    ├── CloseMonthDialog.tsx
    ├── AdjustmentDialog.tsx
    └── StartingBalanceForm.tsx

app/(app)/blocks/[blockId]/dashboard.tsx   # admin month dashboard (+ close, adjustments)
app/(app)/reports.tsx                      # replaces placeholder: month-by-month report + Export

__tests__/features/dashboard/…
```

**Structure Decision**: Single Expo project as in previous features; new feature folder `src/features/dashboard`. The admin home summary card links to the dashboard; the Reports tab shows the report.

## Complexity Tracking

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| Hosting: stack direction says Cloudflare Pages, repo has `vercel.json` (carried from 007) | Not affected by this feature | Decide separately; no change here. |
| SheetJS from its CDN tarball instead of the npm registry | The npm `xlsx` package is stuck at 0.18.5 with known advisories; SheetJS publishes fixed versions only on its CDN | Hand-writing XLSX (zip + XML) is more code to maintain; CSV is not what the user asked for. |

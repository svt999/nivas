# Research: Block Dashboard, Balance and Month Close

## R1. One summary function built from existing calculations

- **Decision**: `block_month_summary(block, month)` returns every dashboard figure in one row, composed from `tanker_month_summary` (003), `block_month_spending_totals` (006), `bill_payment_state` (007) and `bills`. Spent = tanker cost + expenses + paid AMCs; collected = verified payments by `paid_on`; pending = sum of per-bill `due_paise` for the month's bills.
- **Rationale**: One definition of each figure (Principle VI); the dashboard, close snapshot and report all use it, so they always agree.
- **Alternatives**: Computing on the client from several calls (money maths on the client, forbidden); a materialised table updated by triggers (complex, easy to drift).

## R2. Balance = last closed snapshot + net of open months

- **Decision**: Months close in order from the starting month, so closed months form a prefix. `block_opening_balance(block, month)` = closing in the latest closed snapshot before `month` (or the starting balance if none) + Σ(collected − spent + adjustments) for the open months between. Closed months always show their snapshot.
- **Rationale**: Closed figures never change even if underlying rows somehow did; open months stay live; cost is at most the number of open months (normally 1–2).
- **Alternatives**: Recursive recomputation from the starting month every time (slower, and would let old data change the balance); storing a running balance per month (needs updating on every write).

## R3. Switching on the closed-month lock

- **Decision**: Replace the body of `month_is_closed(block, month)` (stub in 0017) with `exists (select 1 from month_closes …)`, made `SECURITY DEFINER` so the check works for any caller whatever RLS hides. All existing guard triggers (readings, bills, tankers, expenses, AMC payment date, payments) already call it; adjustments get the same guard.
- **Rationale**: Earlier features were built for this; no change to their rules.
- **Alternatives**: New per-table checks (duplication).

## R4. Close-month checks and snapshot

- **Decision**: `close_month(block, month)` requires: caller is block admin; starting balance exists and `month ≥ start_month`; previous month closed unless `month = start_month`; month not closed; month is not in the future (it may be the current month). It returns warnings separately via `close_month_preview(block, month)` (waiting payments, out-of-date bills, flats without readings) which the dialog shows; closing does not require them to be zero. The snapshot is the `block_month_summary` row (incl. unpaid flats and category totals) stored as JSONB with `closed_by`, `closed_at`. A row lock on `block_balance_starts` serialises closes per block.
- **Rationale**: Matches spec FR-010/FR-011; warnings inform without blocking.

## R5. Adjustments

- **Decision**: `balance_adjustments(entry_month, amount_paise ≠ 0 signed, reason 1–300, corrects_month nullable)`. Entry month must be open (guard trigger). They change only the balance, shown as their own line.
- **Rationale**: Keeps closed months immutable (Principle VIII).

## R6. Excel export in the browser

- **Decision**: SheetJS (`xlsx` 0.20.x installed from `https://cdn.sheetjs.com/`), building the workbook from the report rows already on screen (`json_to_sheet` with rupee numbers derived by string conversion from paise, not float maths). Web: `XLSX.writeFile` triggers a download. Native (later): `write({type:'base64'})` → `expo-file-system` → `expo-sharing`. File name `{block}-report-{from}-{to}.xlsx`.
- **Rationale**: Works in mobile browsers, no server, free. Amounts as numbers so they can be summed in Excel.
- **Alternatives**: Edge Function generating the file (server cost/complexity); CSV (not Excel); ExcelJS (much larger bundle).

## R7. Paid-plan gate for export

- **Decision**: `block_month_report` also returns `can_export` (`apartments.plan = 'paid'`). The button is shown for everyone; free plans get the paid-plan explanation (reusing the wording of `FREE_PLAN_FLAT_LIMIT`). The report data itself is not paid-only.
- **Rationale**: The file contains only data the admin can already see, so a client-side gate is acceptable; the check value comes from the server. Feature 9 manages plans.

## R8. Water difference

- **Decision**: delivered = tanker litres of the month; used = Σ `bills.litres_used` for bills of the month; difference = delivered − used; percentage = difference × 100 / delivered rounded to 1 decimal (null when delivered = 0).

## R9. Screens and navigation

- **Decision**: New `blocks/[blockId]/dashboard` (admin) reached from the admin home summary card and a "Dashboard" row; Close month and adjustments live on it. The Reports tab placeholder `/reports` becomes the month-by-month report for the current block.
- **Rationale**: Keeps the four-tile home and four-tab nav unchanged.

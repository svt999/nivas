# Research: Expenses and AMC

All Technical Context unknowns are resolved below. No NEEDS CLARIFICATION remain.

## R1. Storage units and exactness

- **Decision**: Amounts stored as whole paise (`bigint`); dates as `date`. Inputs arrive as decimal rupee strings and are converted in the RPCs, as in feature 003.
- **Rationale**: Principle VI (no floating-point money); same convention as `tanker_deliveries.rate_paise`.
- **Alternatives**: `numeric(12,2)` rupees — rejected for consistency with existing tables.

## R2. Two tables, one spending view

- **Decision**: `expenses` holds regular expenses (6 fixed categories). `amc_contracts` holds contracts with a nullable `paid_on` date. A server function `block_month_spending(block_id, month)` unions expenses in the month with AMCs whose `paid_on` is in the month, labelled `lift_amc` / `generator_amc`, and returns per-category totals and a grand total.
- **Rationale**: FR-007/FR-008 — a paid AMC counts exactly once, sourced only from the contract. No duplicate expense row means mark-unpaid cannot leave an orphan.
- **Alternatives**: Insert an expense row when an AMC is paid — rejected: two sources of truth, easy to double count or orphan.

## R3. Payment date vs. contract dates; late payment

- **Decision**: `paid_on` is independent of `start_date`/`end_date`. When marking paid with `paid_on > end_date`, the form pre-fills `start = paid_on`, `end = paid_on + 1 year − 1 day` (FR-007a). The `mark_amc_paid` RPC accepts optional new start/end and validates `end > start`.
- **Rationale**: Clarification session 2026-12-27. Pre-fill is calendar arithmetic, not money, so a small shared helper is fine on the client; the server still validates.
- **Alternatives**: Server silently rewrites dates — rejected: admin must be able to adjust before saving.

## R4. Closed-month enforcement

- **Decision**: BEFORE triggers on both tables call the existing `month_is_closed()` (still `false` until feature 7). Expenses: check old and new `expense_date`. AMCs: check old and new `paid_on` month only when `paid_on` or `amount_paise` changes, or the row is deleted while paid. Changes to only `start_date`, `end_date`, `vendor`, `note` are allowed in closed months (FR-007b).
- **Rationale**: Principle VIII enforced in the database; contract dates do not change any month's spending.
- **Alternatives**: Block every edit of an AMC paid in a closed month — rejected by the clarification.

## R5. Super admin date corrections

- **Decision**: No table policy for the super admin. A `security definer` RPC `update_amc_dates(amc_id, start_date, end_date, paid_on)` allows the caller if `is_block_admin(block_id)` or `has_support_access(apartment_id)`; for the super admin path it writes a `support_access_log` row with event `used` and detail `{action:'update_amc_dates', amc_id}`. The audit trigger records old/new values with the super admin as actor.
- **Rationale**: Principle V forbids super admin access without an active grant; this keeps the user's request within the constitution.
- **Alternatives**: Always-on super admin edit — rejected, needs constitution amendment.
- **Scope note (implementation)**: `update_amc_dates()` and a logged `support_list_amc_contracts()` are built and tested. The app has no screen yet where the super admin opens an apartment's data under a grant, so the super admin UI for this is a follow-up; block and apartment admins correct dates through the normal edit screen.

## R6. Contract status and reminders

- **Decision**: `list_amc_contracts(block_id)` returns each contract with a computed `status` (`upcoming`, `active`, `ending_soon`, `ended`), `days_left`, `is_superseded`. `amc_reminders(block_id)` returns admin-only rows where `0 ≤ end_date − today ≤ 30` and no other contract of the same type has a later `end_date` (FR-012). "Today" is `(now() at time zone 'Asia/Kolkata')::date`.
- **Rationale**: One timezone and one rule on the server; screens only display. In-app reminder (home screen card + list chip); push is feature 9.
- **Alternatives**: Scheduled job writing reminder rows — rejected: no scheduler needed on free plan, computed on read.

## R7. Receipt photos

- **Decision**: Private Supabase Storage bucket `receipts`, path `{apartment_id}/{block_id}/{expense_id}.jpg`. `storage.objects` policies: select for `is_block_member(block_id from path)`, insert/update/delete for `is_block_admin(...)`. Client picks with `expo-image-picker`, resizes to max 1280 px long edge and JPEG quality 0.6 with `expo-image-manipulator` (≈100–250 KB), uploads, then sets `expenses.receipt_path`. Displayed through a short-lived signed URL. Bucket file size limit 1 MB, mime `image/jpeg`.
- **Rationale**: FR-015; Supabase Free has 1 GB storage. Both packages are free Expo modules that work on web (PWA first).
- **Failure handling**: The photo is uploaded first under a unique name (`{timestamp}-{random}.jpg`) and the expense row is saved only after the upload succeeds. If the upload fails, nothing is saved and the form offers "Save without photo" (spec edge case). If the row save fails after an upload, the uploaded file is removed. Replaced or deleted receipts are removed best-effort.
- **Alternatives**: Store image in database as bytea — rejected (DB limit 500 MB). Upload without resize — rejected (storage limit).

## R8. Audit and history

- **Decision**: Reuse `audit_row_change()` triggers on both tables. A `spending_history(block_id, limit)` function returns expense and AMC changes, newest first, as `tanker_history` does.
- **Rationale**: FR-011, Principle VIII; same pattern as feature 003.

## R9. Stack items for later features

- Push notifications for AMC due (feature 9), month close (feature 7), owner screens (feature 8) and tanker cost in spending totals (feature 7 dashboard) are not built here. `block_month_spending` excludes tankers; feature 7 adds them.

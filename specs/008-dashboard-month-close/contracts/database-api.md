# Contract: Database API

Called with supabase-js `rpc()`. Errors: SQLSTATE `P0001` with a code in `message`; refusals `42501` / `NOT_ALLOWED`. Amounts in as rupee strings, out as whole paise.

| Function | Caller | Result / rules |
|---|---|---|
| `block_month_summary(block_id, month)` | block admin, apartment admin | One JSON object (data-model.md § Month summary). Closed months return the snapshot. |
| `support_read_block_summary(block_id, month)` | super admin with active grant | Same row; logs `used`. |
| `close_month_preview(block_id, month)` | block admin | `can_close`, `blocker` (`NO_STARTING_BALANCE`, `BEFORE_START`, `PREVIOUS_OPEN`, `ALREADY_CLOSED`, `FUTURE_MONTH` or null), `waiting_payments`, `out_of_date_bills`, `flats_without_reading`. |
| `close_month(block_id, month)` | block admin | Saves snapshot. Errors: same blocker codes. |
| `set_starting_balance(block_id, start_month, amount)` | block admin | Upsert; amount may be negative or 0. For apartments created after the tracking-month change, the stored start month is the apartment’s creation month; existing apartments retain the submitted month. `MONTH_CLOSED` if the old or new start month is closed. |
| `block_starting_balance(block_id)` | block admin | Row or none. |
| `block_tracking_start_month(block_id)` | block admin | The application-defined tracking month for a new apartment, or null for existing apartments that retain a manually selected month. |
| `add_adjustment(block_id, entry_month, amount, reason, corrects_month)` | block admin | `INVALID_AMOUNT` (0 or > 2 decimals), `REASON_REQUIRED`, `INVALID_MONTH`, `MONTH_CLOSED`. |
| `update_adjustment(id, amount, reason, corrects_month)` / `delete_adjustment(id)` | block admin | Same rules; entry month must be open. |
| `list_adjustments(block_id, month)` | block admin | Rows with creator email. |
| `block_month_report(block_id, from_month, to_month)` | block admin | One row per month (≤ 60): month, billed, collected, pending, spent, tankers, avg rate, cost per KL, opening, closing, is_closed; plus `can_export` (paid plan). `INVALID_MONTH` if from > to or range > 60. |

## Error codes (new)

| Code | Message |
|---|---|
| `NO_STARTING_BALANCE` | "Set the starting balance first." |
| `BEFORE_START` | "This month is before the starting balance month." |
| `PREVIOUS_OPEN` | "Close the previous month first." |
| `ALREADY_CLOSED` | "This month is already closed." |
| `FUTURE_MONTH` | "You can't close a month that hasn't started." |
| `REASON_REQUIRED` | (existing) |
| `PAID_PLAN_REQUIRED` (client) | "Excel export is part of the paid plan, along with more blocks and flats, phone sign-in, reminders and PDF statements." |

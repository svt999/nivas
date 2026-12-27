# Contract: Database API

Called with supabase-js `rpc()`. Errors: SQLSTATE `P0001` with a code in `message`; refusals `42501` / `NOT_ALLOWED`. Amounts arrive as rupee strings, stored as paise.

## Payment details

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `save_payment_details(block_id, account_name, bank_name, account_number, ifsc, upi_id, qr_path)` | block admin, apartment admin | | Upsert; validates; no-op (no audit, no notice) when nothing changed; sets `changed_at`. |
| `block_payment_details` (table select) | block members | | One row or none. |
| `payment_details_notice(block_id)` | owner | | `changed_at` when unseen, else no row. |
| `ack_payment_details(block_id)` | block member | | Records `seen_at = now()`. |
| `payment_details_history(block_id, limit)` | block admin | | Audit rows with actor email, old/new values. |

## Payments

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `submit_payment(bill_id, amount, paid_on, upi_ref, screenshot_path)` | owner of the bill's flat, or block admin | | New `waiting` row. `PAYMENT_WAITING`, `BILL_ALREADY_PAID`, `DUPLICATE_UPI_REF`, `INVALID_UPI_REF`, `INVALID_AMOUNT`, `INVALID_PAYMENT_DATE`, `NO_PAYMENT_DETAILS`. |
| `verify_payment(payment_id)` | block admin | | waiting → verified. `MONTH_CLOSED`. |
| `reject_payment(payment_id, reason)` | block admin | | waiting → rejected. `REASON_REQUIRED`. |
| `undo_payment_verification(payment_id, reason)` | block admin | | verified → rejected. `REASON_REQUIRED`, `MONTH_CLOSED`. |
| `record_cash_payment(bill_id, amount, paid_on, note)` | block admin | | New `verified` cash row. `PAYMENT_WAITING`, `BILL_ALREADY_PAID`, `MONTH_CLOSED`. |
| `my_bill_payments(block_id, month default null)` | owner | | Per owned flat: bill id, flat number, total, verified, due, `upi_amount`, status, latest reason, payments list. |
| `block_payment_overview(block_id, month)` | block admin | | Per flat bill: total, verified, due, status. |
| `waiting_payments(block_id)` | block admin | | Waiting rows with flat number, month, bill total, amount, ref, paid_on, screenshot_path, submitted_at. |
| `block_month_collections(block_id, month)` | block admin | | `collected_paise` = verified payments with `paid_on` in month (for the feature 7 dashboard). |
| `support_read_block_collections(block_id, month)` | super admin with active grant | | Same total; logs `used`. |

## Error codes (new)

| Code | Message |
|---|---|
| `INVALID_ACCOUNT_NAME` / `INVALID_BANK_NAME` | "Enter the account name." / "Enter the bank name." |
| `INVALID_ACCOUNT_NUMBER` | "Enter the account number (9 to 18 digits)." |
| `INVALID_IFSC` | "Enter a valid IFSC, for example SBIN0001234." |
| `INVALID_UPI_ID` | "Enter a valid UPI ID, for example name@bank." |
| `INVALID_QR_PATH` / `INVALID_SCREENSHOT_PATH` | "This image doesn't belong to this block." |
| `NO_PAYMENT_DETAILS` | "Payment details have not been added yet. Please contact your block admin." |
| `INVALID_UPI_REF` | "Enter the 12-digit UPI transaction reference." |
| `DUPLICATE_UPI_REF` | "This transaction reference has already been used." |
| `INVALID_PAYMENT_DATE` | "Enter the date you paid (not in the future)." |
| `PAYMENT_WAITING` | "A payment for this bill is already waiting for the admin." |
| `BILL_ALREADY_PAID` | "This bill is already paid." |
| `REASON_REQUIRED` | "Give a reason so the owner knows what to fix." |
| `INVALID_STATE` | "This payment has already been handled." |

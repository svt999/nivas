# Data Model: Owner View and Monthly Statement

No new tables. Read models returned by functions (all amounts whole paise, water whole litres).

## OwnerBillRow (`owner_block_bills`)

| Field | Rule |
|---|---|
| flat_number | text; the only identifier returned for other flats |
| is_mine | boolean; caller owns this flat |
| own_flat_id | uuid for the caller's own flats only; null for every other flat |
| litres_used | integer ≥ 0 |
| water_charge_paise | bigint |
| fixed_maintenance_paise | bigint |
| total_paise | bigint |

Never contains owner name, phone, email, other flats' ids, or payment status.

## OwnerAccounts (`owner_block_accounts`)

`month_summary_any` fields minus `unpaid_flats`, `pending_paise`, `closed_by_email`:
month, billed_paise, collected_paise, spent_paise, spent_by_category, tanker_count, avg_rate_paise, cost_per_kl_paise, delivered_litres, used_litres, water_difference_litres, water_difference_pct, adjustments_paise, balance_started, opening_paise, closing_paise, is_closed, closed_at.

## PaymentHistoryRow (`my_payment_history`)

| Field | Rule |
|---|---|
| id | payment id |
| flat_number | caller's flat |
| billing_month | month of the bill paid |
| paid_on | date |
| method | `upi` / `cash` |
| amount_paise | bigint |
| upi_ref | text or null |
| status | `waiting` / `verified` / `rejected` |
| reason | text or null |

## Statement (`my_statement`)

| Field | Rule |
|---|---|
| apartment_name, block_name, flat_number, month | text / date |
| bill | litres_used, previous_reading, current_reading, water_charge_paise, fixed_maintenance_paise, total_paise |
| payments | PaymentHistoryRow[] for this bill |
| verified_paise, due_paise, status | from `bill_payment_state` |
| accounts | OwnerAccounts for the month |
| is_closed | month closed |
| generated_at | timestamptz |
| can_download | apartment plan is paid |

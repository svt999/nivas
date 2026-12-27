# Contract: Database API

Called through supabase-js `rpc()`. Errors are SQLSTATE `P0001` with a stable code in `message`; RLS refusals are `42501` (`NOT_ALLOWED`). Amounts arrive as decimal rupee strings and are stored as whole paise.

## Expenses

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `add_expense(block_id, month, category, amount, expense_date, note, receipt_path)` | block admin or apartment admin | | New id. Derives `apartment_id`. Date in month; note required for `other`; receipt path must be in this block's folder. |
| `update_expense(expense_id, month, category, amount, expense_date, note, receipt_path)` | same | | Same validation; refuses closed old/new month. |
| `delete_expense(expense_id)` | same | | Refuses closed month. Client then removes the receipt object. |

List: plain select on `expenses` by `block_id` and date range, ordered `expense_date, created_at`.

## AMC

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `add_amc(block_id, amc_type, vendor, start_date, end_date, amount, note)` | block admin or apartment admin | | New id, unpaid. |
| `update_amc(amc_id, amc_type, vendor, start_date, end_date, amount, note)` | same | | Amount change refused if paid in a closed month. |
| `mark_amc_paid(amc_id, paid_on, start_date default null, end_date default null)` | same | new dates optional (late-payment pre-fill) | Refuses closed `paid_on` month. |
| `mark_amc_unpaid(amc_id)` | same | | Refuses if current `paid_on` month is closed. |
| `delete_amc(amc_id)` | same | | Refuses if paid in a closed month. |
| `update_amc_dates(amc_id, start_date, end_date, paid_on)` | block admin, apartment admin, **or super admin with active support access** | | Security definer. Super admin path logs `support_access_log` event `used`. Start/end changes allowed in closed months; `paid_on` change follows closed-month rule. |
| `list_amc_contracts(block_id)` | block member | | Rows + `status`, `days_left`, `is_superseded`, newest `end_date` first. |
| `amc_reminders(block_id, today default India date)` | block admin only (everyone else gets an empty set) | | `amc_id, amc_type, vendor, end_date, days_left`. |

## Spending and history

| Function | Caller | Result |
|---|---|---|
| `block_month_spending_items(block_id, month)` | block member | Date-ordered expenses and AMCs paid in the month: item id, source (`expense`/`amc`), category, date, amount_paise, note, vendor, receipt_path. |
| `block_month_spending_totals(block_id, month)` | block member | 8 categories, zero-filled, fixed order, with `month_total_paise` on every row. |
| `support_list_amc_contracts(block_id)` | super admin with active grant | The block's contracts; logs `used`. |
| `spending_history(block_id, limit)` | block admin | Expense and AMC changes, newest first, with actor email and old/new values. |
| `support_read_block_spending(block_id, month)` | super admin with active grant | Totals only; logs `used`. |

## Error codes

| Code | When | Message shown |
|---|---|---|
| `DATE_OUT_OF_MONTH` | expense date not in month | "Choose a date in {month}." |
| `INVALID_CATEGORY` | unknown category | "Choose a category." |
| `INVALID_AMOUNT` | ≤ 0 or > 2 decimals | "Enter an amount more than ₹0, with up to 2 decimals." |
| `NOTE_REQUIRED` | category `other` with no note | "Add a short note for 'Other'." |
| `INVALID_NOTE` | over 500 chars | "Use up to 500 characters." |
| `INVALID_VENDOR` | blank or over 100 chars | "Enter the vendor name." |
| `INVALID_AMC_TYPE` | not lift/generator | "Choose Lift or Generator." |
| `INVALID_DATES` | end ≤ start | "End date must be after the start date." |
| `ALREADY_PAID` / `NOT_PAID` | mark paid twice / unpaid when unpaid | "This contract is already paid." / "This contract is not paid." |
| `MONTH_CLOSED` | write touches a closed month | "This month is closed and can't be changed." |
| `NOT_FOUND` | row missing or not visible | "This item no longer exists." |
| `NOT_ALLOWED` | wrong role, scope, or no support grant | "You don't have permission to do this." |

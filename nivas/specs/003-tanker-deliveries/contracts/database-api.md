# Contract: Database API

Called through supabase-js `rpc()`. Errors are SQLSTATE `P0001` with a stable code in `message`; RLS refusals are `42501` (`NOT_ALLOWED`). Amounts arrive as decimal strings (rupees, KL) and are stored as whole paise and litres.

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `add_tanker_delivery(block_id, month, delivery_date, tanker_count, rate, capacity_kl, vendor, note)` | block admin of the block, or apartment admin | `month` is the first day of the selected month | New delivery id. Derives `apartment_id`. Refuses a closed month. |
| `update_tanker_delivery(delivery_id, month, delivery_date, tanker_count, rate, capacity_kl, vendor, note)` | same | | Same validation; refuses if the existing or new date is in a closed month. |
| `delete_tanker_delivery(delivery_id)` | same | | Refuses a closed month. |
| `tanker_month_summary(block_id, month)` | any block member | | One row with the five values from [data-model.md](../data-model.md). Zeros and nulls for an empty month. |
| `tanker_prefill(block_id)` | block admin | | `rate_paise`, `capacity_litres`, `source`. |
| `tanker_history(block_id, limit)` | block admin or apartment admin | | Newest first: row id, action, time, actor email, old and new values, including deleted rows. Not limited to one month. |
| `support_read_tanker_summary(block_id, month)` | super admin with an active grant | | The summary row only; writes a `used` log row; otherwise `NOT_ALLOWED`. |

Reading the list uses a plain select on `tanker_deliveries` filtered by `block_id` and date range, ordered by `delivery_date, created_at`.

## Error codes

| Code | Raised when | Message shown |
|---|---|---|
| `DATE_OUT_OF_MONTH` | date not within the selected month | "Choose a date in {month}." |
| `INVALID_TANKER_COUNT` | count < 1 or not whole | "Enter a whole number of tankers (1 or more)." |
| `INVALID_RATE` | rate < 0 or more than 2 decimals | "Rate must be ₹0 or more, with up to 2 decimals." |
| `INVALID_CAPACITY` | capacity ≤ 0, > 50 or more than 3 decimals | "Capacity must be more than 0 and at most 50 KL." |
| `INVALID_VENDOR` | blank or over 100 chars | "Enter the vendor name." |
| `INVALID_NOTE` | over 500 chars | "Use up to 500 characters." |
| `MONTH_CLOSED` | write touches a closed month | "This month is closed and can't be changed." |
| `NOT_FOUND` | delivery missing or not visible | "This delivery no longer exists." |
| `NOT_ALLOWED` | wrong role or scope | "You don't have permission to do this." |

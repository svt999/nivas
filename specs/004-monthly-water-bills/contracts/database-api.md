# Contract: Database API

Called through supabase-js `rpc()`. Errors are SQLSTATE `P0001` with a stable code in `message` and optional JSON in `details`; refusals are `42501` (`NOT_ALLOWED`). `month` is the first day of the billing month. Readings are integers (whole litres).

| Function | Caller | Input | Result / rules |
|---|---|---|---|
| `billing_sheet(block_id, month)` | block admin | | One row per active flat: `flat_id`, `flat_number`, `owner_name`, `digits`, `previous_reading`, saved reading fields (`current_reading`, `handling`, `new_start_reading`, `note`, `litres_used`, `warning_confirmed`, `photo_path`) or nulls, `bill_status` |
| `save_meter_reading(flat_id, month, current_reading, handling, new_start_reading, note, confirm)` | block admin | `handling` is `none`, `rollover` or `replaced` | `(saved, litres_used, warning)`. With `warning` set and `confirm = false`, nothing is saved. Computes previous reading and litres in the database. |
| `set_reading_photo(reading_id, path)` | block admin | `path = null` removes | Validates the path matches the reading |
| `generate_bills(block_id, month)` | block admin | | Allocates tanker cost across total metered usage for active flats; stores tanker-delivered and metered litres separately. Refuses zero total usage. One row per billed flat: `flat_id`, `flat_number`, `status` (`new`, `changed`, `unchanged`), `litres_used`, `old_water_paise`, `new_water_paise`, `old_total_paise`, `new_total_paise` |
| `bills_out_of_date(block_id, month)` | block admin | | Flats whose bills no longer match tanker totals, metered-usage denominator, settings or readings |
| `my_flat_bills(month)` | owner | | The caller's own flat bill(s) and reading |
| `support_read_bills(block_id, month)` | super admin with an active grant | | The month's bill list; writes a `used` log row; otherwise `NOT_ALLOWED` |

Admins and owners may also read `bills` and `meter_readings` directly (RLS limits owners to their own flat).

## Error codes

| Code | Raised when | Message shown |
|---|---|---|
| `INVALID_READING` | not a whole number, negative, or not below 10^digits | "Enter the reading in whole litres, with at most {digits} digits." |
| `LOWER_READING_NEEDS_CHOICE` | current < previous and handling is `none` | "This reading is lower than the last one. Choose rolled over or meter replaced." |
| `INVALID_MONTH` | month is not the first day of a month | "Choose a valid billing month." |
| `INVALID_ROLLOVER` | handling `rollover` but current ≥ previous | "A rollover needs a reading lower than the last one." |
| `INVALID_REPLACEMENT` | `replaced` without a new starting reading or note, or current below the new start | "Enter the new meter's starting reading and a note." |
| `INVALID_NOTE` | note over 500 characters | "Use up to 500 characters." |
| `NO_TANKER_ENTRIES` | the month has no tanker deliveries | "Add this month's tanker deliveries before generating bills." |
| `NO_METERED_USAGE` | total usage across active flats is zero | "Enter positive water usage before generating bills." |
| `MISSING_READINGS` | an active flat has no reading (details list the flat numbers) | "Enter readings for: A-101, A-102." |
| `INVALID_PHOTO_PATH` | path does not match the reading | "This photo doesn't belong to this reading." |
| `MONTH_CLOSED` | any write to a closed month | "This month is closed and can't be changed." |
| `NOT_FOUND` | flat or reading missing or not visible | "This item no longer exists." |
| `NOT_ALLOWED` | wrong role or scope | "You don't have permission to do this." |

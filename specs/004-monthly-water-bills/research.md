# Research: Monthly Meter Readings and Water Bills

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-25

## R1. Derived values are never client-writable

- **Decision**: `meter_readings` and `bills` get SELECT policies only. `save_meter_reading`, `set_reading_photo` and `generate_bills` are SECURITY DEFINER functions that check `is_block_admin(block_id)` explicitly, compute every derived value, and write. `search_path` is empty and execute is revoked from `anon`.
- **Rationale**: Principle VI: the database decides litres used, warnings, charges and totals. A table policy would let a modified client write any number.
- **Alternatives**: Invoker RPCs plus write policies (the feature 003 pattern) were rejected because the stored litres and amounts are derived, not user-entered.

## R2. Tanker expenses allocated by metered usage

- **Decision**: Water charge in paise for one flat:

  ```text
  water_charge_exact_paise = litres_used * total_tanker_cost_paise / total_metered_litres
  total_metered_litres = sum(litres_used) for active flats in the block/month
  total_paise = ceil((fixed_maintenance_paise + water_charge_exact_paise) / 100) * 100
  water_charge_paise = total_paise - fixed_maintenance_paise
  ```

  `total_tanker_cost_paise` comes from `tanker_month_summary()` and sums `count * rate` exactly. `total_metered_litres` sums current readings for active flats; it may include water from tanker, borewell, or other sources. Only tanker expenses are allocated by this formula. The division uses `numeric` without intermediate rounding; each combined flat bill is rounded up to a whole rupee at the end. The displayed `cost_per_kl_paise` remains the supplier-side cost per KL delivered.
- **Worked checks**: 23 × ₹1,400 gives tanker expenses of ₹32,200. If active flats use 267,602 L in total, the exact allocation rate is ₹120.32795 per kL. A flat using 100,000 L has an exact tanker-cost share of ₹12,032.79. Before final per-bill rounding, all exact shares sum to ₹32,200.
- **Rationale**: Allocates the recorded tanker expense across flats in proportion to all water they meter, including water from unmetered alternative sources.
- **Alternatives**: Dividing by tanker-delivered litres prices only the tanker volume; when total flat usage exceeds delivered tanker volume, allocated charges exceed recorded tanker expenses.

## R3. Rollover, replacement and previous reading

- **Decision**: `meter_litres_used(previous, current, digits, handling, new_start)`:
  - `none`: requires `current >= previous`; litres = `current - previous`.
  - `rollover`: requires `current < previous`; litres = `10^digits - previous + current` (92,500 → 07,500 on 5 digits = 15,000).
  - `replaced`: requires `new_start` and a note; `new_start < 10^digits`, `current >= new_start`; litres = `current - new_start`.
  A lower current reading with handling `none` raises `LOWER_READING_NEEDS_CHOICE`. All readings must be below `10^digits` of the flat's current meter.
- **Previous reading**: `flat_previous_reading(flat_id, month)` is the `current_reading` of the latest reading before the month, else the meter's `starting_reading`. After a replacement the next month therefore starts from that month's current reading, as specified.
- **Meter table**: the first saved reading sets `meters.locked_at` (reserved for this feature in 0008). The replacement is recorded on the reading (`handling = 'replaced'`, `new_start_reading`, `note`); `meters.digits` stays, and `meters.replaced_at` is left unused. This avoids a second locked meter row and keeps history in one place.
- **Alternatives**: Creating a new `meters` row per replacement was rejected because the lock trigger forbids changing the starting reading and it adds a join to every query.

## R4. Usage warnings and confirmation

- **Decision**: "Usual usage" is the average of `litres_used` over the flat's previous three readings; with none, there is no double-usage warning. Warnings: `high` when `litres_used > 2 × usual`; `low` when `litres_used < 100`. `save_meter_reading(..., p_confirm boolean)` returns `(saved, litres_used, warning)`. With a warning and `p_confirm = false` nothing is written and `warning` is returned; the app shows the dialog and calls again with `p_confirm = true`. A confirmed warning is stored (`warning_confirmed`).
- **Rationale**: History lives in the database, so the decision does too. The average is in whole litres, compared without rounding the threshold (`litres * 3 > sum_of_prev` for three readings; written with exact integer arithmetic).
- **Alternatives**: Computing warnings in the app was rejected because it would need the previous usage on the client.

## R5. Generation, regeneration and change reporting

- **Decision**: `generate_bills(block_id, month)` refuses when `total_tankers = 0` (`NO_TANKER_ENTRIES`), an active flat has no reading (`MISSING_READINGS` with flat numbers), or total active-flat usage is zero (`NO_METERED_USAGE`). Otherwise it upserts one bill per active flat with a snapshot (`tanker_cost_paise`, delivered `tanker_litres`, `fixed_maintenance_paise`, `litres_used`) and returns each flat's `status` (`new`, `changed`, `unchanged`) with old and new water charge and total. `billing_sheet` detects changes to aggregate metered usage so all affected bills are marked out of date.
- **History**: the audit trigger on `bills` records old and new values per changed bill with the actor and time; unchanged bills are not rewritten (the upsert only updates when a value differs), so a no-change regeneration writes nothing and the app says so.
- **Rationale**: One function keeps generation and regeneration identical and testable; the snapshot detects stale bills without a scheduler.
- **Alternatives**: A separate run-history table was rejected because the audit log already keeps old and new values.

## R6. Meter photos

- **Decision**: Private bucket `meter-photos`, limited to JPEG and 500 KB, created by migration. Path: `{apartment_id}/{block_id}/{flat_id}/{YYYY-MM}.jpg` (one photo per reading; replacing overwrites). Storage policies: SELECT for block admins and the flat's owner; INSERT, UPDATE, DELETE for the block admin of the block in the path only. `set_reading_photo(reading_id, path)` validates the path matches the reading's apartment, block, flat and month. The app resizes to at most 1,280 px on the long side and JPEG quality 0.6 with `expo-image-manipulator` before upload, and shows photos through short-lived signed URLs.
- **Rationale**: Both packages are Expo-managed and work on web; about 150 KB per photo means about 54 MB a year for 30 flats, far below 1 GB.
- **Alternatives**: A public bucket was rejected (private data). Native-only camera modules were rejected (web first).

## R7. Access model

- **Decision**: SELECT on `meter_readings` and `bills`: `is_block_admin(block_id)` or `is_flat_owner(flat_id)` (a new SECURITY DEFINER helper that checks an active owner membership for the flat). Owners therefore read only their own flat's rows; other owners' rows are hidden in the database. No super admin policy; `support_read_bills(block_id, month)` is SECURITY DEFINER, requires `has_support_access`, writes a `used` row to `support_access_log`, and returns the bill list.
- **Rationale**: Principle IV (owner privacy in the database) and Principle V (logged, time-limited super admin reads).

## R8. Closed month and audit

- **Decision**: `before insert or update or delete` triggers on both tables call `month_is_closed(block_id, billing_month)` from feature 003 and raise `MONTH_CLOSED`. `audit_row_change` is attached to both tables. Changing a reading after bills exist does not rewrite the bill; the bill shows as out of date until regenerated.
- **Rationale**: Principle VIII; one closing hook for the whole project.

## R9. Stack items for later features

- **Decision**: Payments, balances, rollover of unpaid amounts, UPI link (Expo Linking), on-device PDF statements and Expo push notifications are later features. They will read `bills.total_paise` and keep the totals-then-round-once rule.

## R10. Month defaults and entry flow

- **Decision**: The default billing month is the month before today's month (`shiftMonth(monthStart(today), -1)` from feature 003). The readings screen shows all active flats ordered by flat number; each row saves on its own so partial progress is kept. A row shows litres used and a status chip (not entered, saved, needs confirmation, bill out of date).
- **Rationale**: Matches the spec's one-list flow and keeps a long list recoverable.

## R11. Free-plan operation

- **Decision**: No new paid service. CI runs the new pgTAP files and Jest suites; the existing web export, Cloudflare Pages deploy and daily keepalive are unchanged. Local Storage works through the Supabase CLI stack.

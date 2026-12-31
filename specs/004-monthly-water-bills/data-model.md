# Data Model: Monthly Meter Readings and Water Bills

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-12-25

Conventions follow [001 data-model](../001-flats-and-settings/data-model.md): uuid keys, money in whole paise, water in whole litres, `apartment_id` and `block_id` on every apartment-data table, RLS enabled. `billing_month` is the first day of the month (`date`).

## meter_readings

| Field | Type | Rules |
|---|---|---|
| id | uuid PK | default `gen_random_uuid()` |
| apartment_id, block_id | uuid not null | FK `(apartment_id, block_id)` → blocks; copied from the flat |
| flat_id | uuid not null | FK `(block_id, flat_id)` → flats |
| billing_month | date not null | first day of a month |
| previous_reading | integer not null | ≥ 0 and below 10^meter digits; set by the function |
| current_reading | integer not null | ≥ 0 and below 10^meter digits, as typed |
| handling | text not null | `none`, `rollover`, `replaced` |
| new_start_reading | integer null | required when `handling = 'replaced'`, otherwise null; below 10^meter digits |
| note | text null | required when `handling = 'replaced'`; trimmed, up to 500 chars |
| litres_used | integer not null | ≥ 0; computed by `meter_litres_used` |
| warning | text null | `high`, `low` or null: the warning raised when saved |
| warning_confirmed | boolean not null | default false; true when the admin confirmed the warning |
| photo_path | text null | storage path of the compressed photo |
| entered_by | uuid FK → auth.users | `auth.uid()` |
| created_at, updated_at | timestamptz | |

Unique `(flat_id, billing_month)`. CHECKs: `(handling = 'replaced') = (new_start_reading is not null)`; `handling = 'replaced' ⇒ note is not null`; `warning is not null ⇒ warning_confirmed`. Index `(block_id, billing_month)`.

Triggers: `set_updated_at`; closed-month guard; `audit_row_change`; first insert for a flat sets `meters.locked_at` (done in the save function).

## bills

| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id, block_id | uuid not null | same composite FKs as readings |
| flat_id | uuid not null | FK `(block_id, flat_id)` → flats |
| billing_month | date not null | first day of a month |
| reading_id | uuid not null | FK → meter_readings, the reading used |
| litres_used | integer not null | snapshot from the reading |
| tanker_cost_paise | bigint not null | snapshot of the month's total tanker cost |
| tanker_litres | bigint not null | snapshot of the month's total litres delivered, > 0 |
| metered_litres | bigint nullable | snapshot of total active-flat metered usage used as the allocation denominator; null on legacy bills |
| fixed_maintenance_paise | bigint not null | ≥ 0; the effective block value at generation |
| water_charge_paise | bigint not null | ≥ 0; rounded combined total minus fixed maintenance |
| water_charge_exact_paise | numeric nullable | exact, unrounded tanker-cost share; null on legacy bills |
| total_paise | bigint not null | fixed maintenance plus water charge; whole rupees (multiple of 100) |
| generated_at | timestamptz not null | updated on regeneration only when a value changed |
| generated_by | uuid FK → auth.users | `auth.uid()` |

Unique `(flat_id, billing_month)`. CHECK `total_paise % 100 = 0`.

Triggers: closed-month guard; `audit_row_change`.

## Derived (no new tables)

| Object | Output |
|---|---|
| `meter_litres_used(previous, current, digits, handling, new_start)` | `integer` litres used, or an error code |
| `flat_previous_reading(flat_id, month)` | `integer` previous reading |
| `flat_usual_usage(flat_id, month)` | `numeric` average litres of the previous three readings, null when none |
| `bills_out_of_date(block_id, month)` | flats whose bill snapshot no longer matches current inputs |
| `is_flat_owner(flat_id)` | boolean, true for the caller's active owner membership of the flat |

## Formulas (database only)

```text
litres_used (none)       = current - previous                       -- current >= previous
litres_used (rollover)   = 10^digits - previous + current           -- current < previous
litres_used (replaced)   = current - new_start_reading
total_metered_litres     = sum(litres_used) for active flats in the block/month
water_charge_exact_paise = litres_used * tanker_cost_paise / total_metered_litres
total_paise              = ceil((fixed_maintenance_paise + water_charge_exact_paise) / 100) * 100
water_charge_paise       = total_paise - fixed_maintenance_paise
```

`tanker_litres` remains a snapshot of tanker-delivered litres; it is not the billing denominator. Tanker costs are allocated across all metered flat usage, regardless of water source. Other source costs are not included unless separately added to the allocated cost.

Worked examples: previous 92,500, current 07,500, 5 digits, rollover → 15,000 L. 23 × ₹1,400 costs ₹32,200. If active flats use 267,602 L in total, the exact allocation rate is ₹120.32795 per kL. A flat using 100,000 L has an exact tanker-cost share of ₹12,032.79; the final bill adds fixed maintenance and rounds the combined total up to a whole rupee.

## Storage

Private bucket `meter-photos`: `{apartment_id}/{block_id}/{flat_id}/{YYYY-MM}.jpg`; JPEG only, 500 KB limit.

## State

```text
Reading: not entered --save--> saved --edit--> saved (month open) ; a warning needs confirmation before it is stored
Bill: (none) --generate--> current --input changes--> out of date --regenerate--> current
Month: open --(later feature closes it)--> closed: readings, photos and bills are refused
```

## Audit

Both tables use the existing `audit_log` (changed columns only on update). Photo path changes are part of reading updates.

## Relationships

```text
flats 1─1 meters; flats 1─* meter_readings 1─0..1 bills
meter_readings.reading_id ← bills
tanker_deliveries (feature 003) → tanker totals → bills (snapshot)
effective_block_settings → fixed maintenance → bills (snapshot)
```

## Access summary

See [contracts/access-matrix.md](./contracts/access-matrix.md).

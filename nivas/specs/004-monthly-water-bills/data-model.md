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
| fixed_maintenance_paise | bigint not null | ≥ 0; the effective block value at generation |
| water_charge_paise | bigint not null | ≥ 0; whole rupees (multiple of 100) |
| total_paise | bigint not null | `fixed_maintenance_paise + water_charge_paise` (CHECK) |
| generated_at | timestamptz not null | updated on regeneration only when a value changed |
| generated_by | uuid FK → auth.users | `auth.uid()` |

Unique `(flat_id, billing_month)`. CHECK `water_charge_paise % 100 = 0`.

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
water_charge_paise       = round(litres_used * tanker_cost_paise / tanker_litres / 100) * 100
total_paise              = fixed_maintenance_paise + water_charge_paise
```

Worked examples: previous 92,500, current 07,500, 5 digits, rollover → 15,000 L. 23 × ₹1,400 of 10 KL (3,220,000 paise, 230,000 L) → 15,000 L → ₹2,100 water. 15 × ₹1,400 + 8 × ₹1,200 (3,060,000 paise, 230,000 L) → 15,000 L → ₹1,996 water.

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

# Data Model: Tanker Deliveries

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-12-24

Conventions follow [001 data-model](../001-flats-and-settings/data-model.md): uuid keys, money in whole paise, water in whole litres, `apartment_id` and `block_id` on every apartment-data table, RLS enabled.

## tanker_deliveries

| Field | Type | Rules |
|---|---|---|
| id | uuid PK | default `gen_random_uuid()` |
| apartment_id | uuid not null | derived from the block in the RPC |
| block_id | uuid not null | FK `(apartment_id, block_id)` → blocks |
| delivery_date | date not null | within the selected month (checked in the RPC) |
| tanker_count | integer not null | ≥ 1 |
| rate_paise | bigint not null | ≥ 0; whole paise per tanker |
| capacity_litres | integer not null | 1–50000; whole litres per tanker |
| vendor | text not null | trimmed, 1–100 chars |
| note | text null | trimmed, up to 500 chars; empty becomes null |
| created_by | uuid FK → auth.users | `auth.uid()`; set on insert |
| created_at, updated_at | timestamptz | `updated_at` via the shared trigger |

Indexes: `(block_id, delivery_date, created_at)` for the list and last-entry lookup.

Multiple rows per block and date are allowed (FR-008); there is no uniqueness constraint.

Triggers: `set_updated_at`; closed-month guard (before insert, update, delete); `audit_row_change` (after insert, update, delete).

## Derived (no new tables)

| Object | Output |
|---|---|
| `tanker_month_summary(block_id, month)` | `total_tankers bigint`, `total_cost_paise bigint`, `total_litres bigint`, `avg_rate_paise bigint null`, `cost_per_kl_paise bigint null` |
| `tanker_prefill(block_id)` | `rate_paise bigint null`, `capacity_litres integer`, `source` (`last_entry` or `block_default`) |
| `month_is_closed(block_id, month)` | boolean; returns false until a later feature supplies month closing |

## Formulas (database only)

```text
total_tankers      = sum(tanker_count)
total_cost_paise   = sum(tanker_count * rate_paise)
total_litres       = sum(tanker_count * capacity_litres)
avg_rate_paise     = round(total_cost_paise / total_tankers)        -- null if total_tankers = 0
cost_per_kl_paise  = round(total_cost_paise * 1000 / total_litres)  -- null if total_litres = 0
```

Worked example (15 × ₹1,400 and 8 × ₹1,200, all 10 KL): `total_cost_paise = 3,060,000`, `total_litres = 230,000`, `avg_rate_paise = 133,043` (₹1,330.43), `cost_per_kl_paise = 13,304` (₹133.04).

## State

```text
Delivery: (none) --add--> recorded --edit--> recorded --delete--> removed   (open month only)
Month: open --(later feature closes it)--> closed: add, edit and delete are refused
```

## Audit

`tanker_deliveries` uses the existing `audit_log` (insert, update with changed columns only, delete with the old values). No new audit table.

## Relationships

```text
apartments 1─* blocks 1─* tanker_deliveries
auth.users 1─* tanker_deliveries (created_by)
effective_block_settings → tanker_prefill (defaults only)
```

## Access summary

See [contracts/access-matrix.md](./contracts/access-matrix.md).

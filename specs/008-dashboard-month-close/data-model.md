# Data Model: Block Dashboard, Balance and Month Close

## block_balance_starts (one per block)

| Column | Type | Rules |
|---|---|---|
| block_id | uuid PK | composite FK (apartment_id, block_id) → blocks |
| apartment_id | uuid not null | |
| start_month | date not null | first day of a month |
| opening_paise | bigint not null | any sign (may be negative) |
| created_by, updated_by | uuid | |
| created_at, updated_at | timestamptz | |

Changes allowed only while `start_month` is open (and, if moving, the new month too). Audit trigger (row id `block_id`). RLS: select/write `is_block_admin`; writes via RPC only.

## month_closes

| Column | Type | Rules |
|---|---|---|
| block_id | uuid | PK part |
| month | date | PK part; first day of month |
| apartment_id | uuid not null | composite FK → blocks |
| snapshot | jsonb not null | the `block_month_summary` row incl. `unpaid_flats`, `spent_by_category` |
| closed_by | uuid not null | |
| closed_at | timestamptz not null | default now() |

Insert only via `close_month`; no update/delete for anyone (trigger refuses). Audit trigger. RLS select `is_block_admin`.

## balance_adjustments

| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id, block_id | uuid not null | composite FK → blocks |
| entry_month | date not null | first day of month; must be open (guard) |
| amount_paise | bigint not null | ≠ 0 (signed) |
| reason | text not null | trimmed 1–300 |
| corrects_month | date null | first day of a month before `entry_month` |
| created_by | uuid | |
| created_at, updated_at | timestamptz | |

Guard trigger on insert/update/delete using `month_is_closed(block_id, entry_month)` (old and new). Audit trigger. RLS select `is_block_admin`; writes via RPCs.

## Month summary (calculated)

| Field | Rule |
|---|---|
| billed_paise | Σ bills.total_paise of the month |
| collected_paise | Σ verified payments with paid_on in the month |
| pending_paise | Σ per-bill due for the month's bills (≥ 0 each) |
| unpaid_flats | [{flat_id, flat_number, due_paise, status}] for bills with due > 0 |
| spent_by_category | expense/AMC categories from `block_month_spending_totals` + `tankers` |
| spent_paise | tanker cost + expenses + paid AMCs |
| tanker_count, avg_rate_paise, cost_per_kl_paise | from `tanker_month_summary` |
| delivered_litres, used_litres, water_difference_litres, water_difference_pct | R8 |
| adjustments_paise | Σ adjustments with entry_month = month |
| opening_paise, closing_paise | R2; closing = opening + collected − spent + adjustments |
| is_closed, closed_at, closed_by_email | from month_closes |
| balance_started | false when no starting balance or month < start_month (balances null) |

## Month state

```text
before start_month: balances "Not set"
open  --close_month--> closed (final; snapshot shown)
```

# Research: Tanker Deliveries

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-24

## R1. Storage, units and exactness

- **Decision**: `rate_paise bigint` (whole paise), `capacity_litres integer` (whole litres), `tanker_count integer`. The app sends rupees and KL as decimal strings; the database converts with the existing `rupees_to_paise` and `kl_to_litres` helpers (0006), so a rate has at most 2 decimals and a capacity at most 3. Capacity is capped at 50 KL, as for the block setting.
- **Rationale**: Constitution VI and VII; no floating point; identical rules to block defaults.
- **Alternatives**: `numeric` rupees were rejected because the project stores paise everywhere.

## R2. Calculations from totals, rounded once

- **Decision**: `tanker_month_summary(block_id, month)` computes
  - `total_tankers = sum(tanker_count)`
  - `total_cost_paise = sum(tanker_count * rate_paise)`
  - `total_litres = sum(tanker_count * capacity_litres)`
  - `avg_rate_paise = round(total_cost_paise::numeric / total_tankers)` (null when no tankers)
  - `cost_per_kl_paise = round(total_cost_paise::numeric * 1000 / total_litres)` (null when no litres)

  Sums use `bigint`/`numeric` so they are exact. Division happens once on the totals and is rounded once to whole paise; nothing is averaged from per-row averages. The example gives 23, 3,060,000 paise, 230,000 L, 133,043 paise (₹1,330.43) and 13,304 paise (₹133.04).
- **Rationale**: Principle VI and FR-013 to FR-015. Returning whole paise keeps the "money is whole numbers" rule; the client only formats.
- **Alternatives**: Returning unrounded numerics and rounding in the app was rejected (calculation would live on the phone). A view over per-row values was rejected because it invites averaging rows.

## R3. Pre-fill rate and capacity

- **Decision**: `tanker_prefill(block_id)` returns the rate and capacity of the block's most recent delivery (by `delivery_date`, then `created_at`), otherwise the block's effective settings (`effective_block_settings`). The tanker rate may be "not set" (null); then the form starts empty and requires a value. Changing an entry never writes to settings (FR-007).
- **Rationale**: One call, one source of truth, tested in the database.
- **Alternatives**: Computing the last entry in the client from the list was rejected because the list is month-limited.

## R4. Closed-month enforcement

- **Decision**: A `before insert or update or delete` trigger on `tanker_deliveries` raises `MONTH_CLOSED` when `month_is_closed(block_id, month_start)` is true for the old or new date. `month_is_closed` is created here and returns false, because closing months belongs to a later feature, which will replace the function body without touching this table. An update that moves a row from an open to a closed month is also refused.
- **Rationale**: Principle VIII requires database enforcement; a stable function boundary avoids a later schema change.
- **Alternatives**: A `billing_months` table now was rejected as out of scope for this spec.

## R5. Change history

- **Decision**: Attach the existing `audit_row_change` trigger (insert, update, delete) to `tanker_deliveries`. Add `tanker_history(block_id, limit)` (SECURITY DEFINER, block-admin check) returning rows with actor email and old and new values, including deleted rows. The per-row `audit_history()` from 0010 covers the edit screen.
- **Rationale**: Reuses an append-only mechanism; deletes remain visible because the log is separate from the table.
- **Alternatives**: Soft-delete columns were rejected: the spec removes the entry from totals and a log already keeps the values.

## R6. Super admin access

- **Decision**: No RLS policy lets the super admin read `tanker_deliveries`. `support_read_tanker_summary(block_id, month)` is SECURITY DEFINER, requires `has_support_access(apartment_id)` from feature 002, writes a `used` row to `support_access_log`, and returns only the summary row.
- **Rationale**: Principle V: reads under a grant must be logged, which a SELECT policy cannot do.
- **Alternatives**: A SELECT policy using `has_support_access` was rejected because reads would not be logged.

## R7. Writes through RPCs, role check through RLS

- **Decision**: `add_tanker_delivery`, `update_tanker_delivery`, `delete_tanker_delivery` are SECURITY INVOKER, as in 001. Table policies allow insert, update, delete only when `is_block_admin(block_id)` (which includes the apartment admin and ignores suspended apartments). The RPCs validate the month and fields and raise stable error codes. A composite foreign key `(apartment_id, block_id)` to `blocks` keeps the IDs consistent; `apartment_id` is derived from the block inside the RPC, never supplied by the client.
- **Rationale**: Matches the existing pattern; a wrong role fails in the database even if the RPC is bypassed.
- **Alternatives**: SECURITY DEFINER RPCs with manual checks were rejected as easier to get wrong.

## R8. Stack items for later features

- **Decision**: UPI link (Expo Linking), on-device PDF statements, Expo push notifications, photo compression and Storage, bill, rollover and balance functions belong to later features. They will reuse `tanker_month_summary()` for the tanker cost and will follow the same totals-then-round-once rule recorded in R2.
- **Rationale**: Outside this feature's spec.

## R9. Month selection

- **Decision**: The app passes the selected month as its first day (`date`). The database checks `date_trunc('month', delivery_date) = p_month`. Month helpers in `src/features/tankers/month.ts` only build the first-of-month value and step previous or next; they perform no date arithmetic on money.
- **Rationale**: One clear boundary, no time zone ambiguity because `delivery_date` is a `date`.

## R10. Free-plan operation

- **Decision**: No new service. CI runs the new pgTAP files and Jest suites; the existing web export, Cloudflare Pages deploy and daily keepalive stay unchanged.

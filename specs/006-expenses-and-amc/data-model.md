# Data Model: Expenses and AMC

## expenses

| Column | Type | Rules |
|---|---|---|
| id | uuid PK | default `gen_random_uuid()` |
| apartment_id, block_id | uuid not null | composite FK → `blocks (apartment_id, id)` |
| category | text not null | one of `common_electricity`, `watchman_salary`, `mops`, `phenyl`, `repairs`, `other` |
| amount_paise | bigint not null | `> 0` |
| expense_date | date not null | within the selected month (RPC check) |
| note | text null | trimmed, 1–500 chars; **required when category = `other`** |
| receipt_path | text null | `{apartment_id}/{block_id}/{timestamp}-{random}.jpg`; the RPC refuses paths outside this block's folder (`INVALID_RECEIPT_PATH`) |
| created_by, created_at, updated_at | | as in `tanker_deliveries` |

Index: `(block_id, expense_date, created_at)`. Triggers: `set_updated_at`, `audit_row_change`, closed-month guard on old/new `expense_date`.

## amc_contracts

| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id, block_id | uuid not null | composite FK → `blocks` |
| amc_type | text not null | `lift` or `generator` |
| vendor | text not null | trimmed, 1–100 chars |
| start_date, end_date | date not null | `end_date > start_date` |
| amount_paise | bigint not null | `> 0` |
| note | text null | trimmed, 1–500 chars |
| paid_on | date null | null = Unpaid; independent of start/end |
| created_by, created_at, updated_at | | |

Index: `(block_id, amc_type, end_date)`, `(block_id, paid_on)`. Triggers: `set_updated_at`, `audit_row_change`, closed-month guard (only when `paid_on` or `amount_paise` changes, or a paid row is deleted).

### AMC state

```text
Unpaid --mark paid(paid_on [, new start/end])--> Paid
Paid   --mark unpaid (paid_on month open)-------> Unpaid
```

Time status (computed, today in Asia/Kolkata): `upcoming` (today < start), `active`, `ending_soon` (0 ≤ end − today ≤ 30), `ended` (today > end).

Late payment pre-fill (paid_on > end_date): start = paid_on, end = paid_on + 1 year − 1 day.

## Derived

- **Month spending item**: union of expenses in month (`source = 'expense'`) and AMCs with `paid_on` in month (`source = 'amc'`, category `lift_amc` / `generator_amc`, date = `paid_on`).
- **Month spending summary**: total paise per category (8 categories, zero-filled) and grand total. Exact integer sums; no rounding needed.
- **AMC reminder**: contract with `ending_soon` status and no other contract of the same type in the block with a later `end_date`.

## Storage

Bucket `receipts` (private, 1 MB limit, `image/jpeg`). Object name first two segments are apartment_id and block_id; policies use them.

# Data Model: Block Payment Details and Payments

## block_payment_details (one per block)

| Column | Type | Rules |
|---|---|---|
| block_id | uuid PK | composite FK (apartment_id, block_id) → blocks |
| apartment_id | uuid not null | |
| account_name | text not null | trimmed, 1–100 |
| bank_name | text not null | trimmed, 1–100 |
| account_number | text not null | `^\d{9,18}$` |
| ifsc | text not null | `^[A-Z]{4}0[A-Z0-9]{6}$` (stored uppercase) |
| upi_id | text not null | `^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$`, stored lowercase |
| qr_path | text null | `{apartment_id}/{block_id}/qr-{ts}.(jpg\|png)` in bucket `payment-qr` |
| changed_at | timestamptz not null | set on every real change |
| changed_by | uuid null | |
| created_at, updated_at | timestamptz | |

Audit trigger with row id `block_id`. RLS: select `is_block_member`; insert/update `is_block_admin`; no delete.

## payment_detail_acks

| Column | Type | Rules |
|---|---|---|
| user_id | uuid | PK part, = auth.uid() |
| block_id | uuid | PK part |
| apartment_id | uuid not null | composite FK → blocks |
| seen_at | timestamptz not null | |

RLS: each user reads/writes only their own rows (and only for blocks they belong to).

## payments

| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id, block_id, flat_id | uuid not null | composite FKs → blocks, flats |
| bill_id | uuid not null | FK → bills(id), must belong to the same flat |
| method | text not null | `upi` or `cash` |
| amount_paise | bigint not null | > 0 |
| paid_on | date not null | not in the future (India date) |
| upi_ref | text null | `^\d{12}$`; required when method = `upi`; null for cash |
| screenshot_path | text null | `{apartment_id}/{block_id}/{flat_id}/{file}.jpg` in `payment-screenshots`; upi only |
| note | text null | trimmed, 1–500 |
| status | text not null | `waiting`, `verified`, `rejected` |
| reason | text null | trimmed 1–300; required when status = `rejected` |
| submitted_by | uuid not null | default auth.uid() |
| reviewed_by | uuid null | |
| reviewed_at | timestamptz null | |
| created_at, updated_at | timestamptz | |

Indexes: unique `(block_id, upi_ref) where status <> 'rejected' and upi_ref is not null`; unique `(bill_id) where status = 'waiting'`; `(block_id, status, created_at)`; `(bill_id)`.

Triggers: `set_updated_at`, `audit_row_change`, closed-month guard on `paid_on` month for verified rows (insert as verified, verify, undo, change amount/date of verified).

RLS: select `is_block_admin(block_id) or is_flat_owner(flat_id)`. No insert/update/delete grants for `authenticated` (writes via definer functions).

### Payment state

```text
(owner submits UPI) --> waiting --verify--> verified --undo(reason)--> rejected
                         waiting --reject(reason)--> rejected
(admin records cash) -------------------> verified
```

### Bill payment status (derived per bill)

| Status | Rule |
|---|---|
| paid | verified sum ≥ bill total |
| waiting | a waiting payment exists (and not paid) |
| partly_paid | 0 < verified sum < total, nothing waiting |
| rejected | latest payment rejected, nothing waiting, verified sum = 0 |
| unpaid | otherwise |

`due_paise = greatest(total_paise − verified_paise, 0)`; `upi_amount` = due as "1234.56" text.

## Storage

| Bucket | Path | Read | Write |
|---|---|---|---|
| `payment-qr` (1 MB, jpeg/png) | `{apt}/{block}/qr-{ts}.{ext}` | block members | block admins |
| `payment-screenshots` (1 MB, jpeg) | `{apt}/{block}/{flat}/{file}.jpg` | flat owner, block admins | flat owner, block admins |

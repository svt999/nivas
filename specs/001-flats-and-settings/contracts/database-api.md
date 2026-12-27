# Contract: Database API (PostgREST tables, views and RPCs)

Clients use supabase-js with the public anon key and the user's session. All access is filtered by RLS ([access-matrix.md](./access-matrix.md)). Money in responses is paise (integer); water in litres (integer).

## Reads

| Resource | Filter the client sends | Returns |
|---|---|---|
| `effective_block_settings` | `block_id=eq.{id}` | one row: effective values + `*_overridden` flags |
| `apartment_settings` | `apartment_id=eq.{id}` | one row (raw apartment defaults) |
| `flats` | `block_id=eq.{id}`, order `flat_number` | id, flat_number, owner_name, is_active |
| `flat_admin_list` (view, invoker) | `block_id=eq.{id}` | flat fields + email, mobile, meter digits, starting_reading, meter_locked, invitation_status — **admins only** (joins `flat_owner_contacts`, so owners get 0 rows) |
| `audit_log` | `table_name`, `row_id` | change history (admins only) |

## RPCs (writes)

All are `SECURITY INVOKER` (RLS applies) unless marked definer. Money parameters are `numeric` sent as **strings**. Errors are raised with SQLSTATE `P0001` and a stable `MESSAGE` code (table below).

### `create_flat(p_block_id uuid, p_flat_number text, p_owner_name text, p_email text, p_mobile text, p_meter_digits smallint, p_starting_reading integer) → uuid`
Creates `flats` + `flat_owner_contacts` + `meters` in one transaction. `p_meter_digits` null ⇒ block's effective `meter_digits`. Returns flat id.

### `update_flat(p_flat_id uuid, p_flat_number text, p_owner_name text, p_email text, p_mobile text) → void`
If the normalised email or mobile changed (replaced by a different value or cleared; empty → value does not count): cancel pending invitations and end active owner memberships for the flat (research R11). Name-only edits change no access.

### `update_flat_meter(p_flat_id uuid, p_digits smallint, p_starting_reading integer) → void`
Fails with `METER_LOCKED` if the meter is locked.

### `set_flat_active(p_flat_id uuid, p_active boolean) → void`

### `delete_flat(p_flat_id uuid) → void`
Fails with `FLAT_HAS_HISTORY` if the meter is locked or any history row references the flat.

### `set_apartment_settings(p_apartment_id uuid, p_fixed_maintenance numeric, p_tanker_capacity_kl numeric, p_tanker_rate numeric, p_meter_digits smallint, p_billing_day smallint) → void`
Rupees/KL in, stored as paise/litres. `p_tanker_rate` null ⇒ not set. Apartment admin only.

### `set_block_settings(p_block_id uuid, p_fixed_maintenance numeric, p_tanker_capacity_kl numeric, p_tanker_rate numeric, p_meter_digits smallint, p_billing_day smallint) → void`
Each parameter null ⇒ remove that override (inherit). Block admin of the block or apartment admin.

### `transfer_block_admin(p_flat_id uuid) → void` (SECURITY DEFINER, explicit `is_block_admin` check)
Makes the flat's joined owner the block admin; ends the previous block admin membership (their owner memberships stay); clears `admin_transfer_pending` for the block. Fails with `NOT_A_JOINED_OWNER` when the flat has no single active owner, and with `42501` when the caller isn't the block admin or apartment admin (research R21).

`update_flat` (above) also ends the block admin role of a replaced owner and sets `flats.admin_transfer_pending`.

### `claim_owner_invitations() → integer` (SECURITY DEFINER)
For the caller's verified email: accepts pending, unexpired invitations, creates owner memberships, marks expired ones `expired`. Returns number of flats joined. Called by the app after every sign-in. Idempotent.

### `prepare_owner_invitation(p_flat_id uuid) → table(invitation_id, email, expires_at, flat_number, apartment_name, block_name)`
Called by the `send-owner-invite` Edge Function **as the caller** (SECURITY INVOKER). Refuses non-admins (`42501 NOT_ALLOWED`), flats without an email (`NO_EMAIL`) and a resend within 60 s (`TOO_SOON`). Cancels a pending invitation to a different email, then refreshes the pending invitation (`sent_at`, `expires_at = now() + 7 days`) or creates one.

### `end_flat_owner_access(p_flat_id uuid) → void` (SECURITY DEFINER, explicit `is_block_admin` check)
Owner-replacement effects used by `update_flat` (research R11): ends active owner memberships for the flat and cancels its pending invitations.

## Error codes

| Code | When | User message (plain language) |
|---|---|---|
| `FLAT_NUMBER_EXISTS` | duplicate in block | "Flat {n} already exists in this block." |
| `INVALID_EMAIL` | bad email | "Enter a valid email address." |
| `INVALID_MOBILE` | not a valid Indian mobile | "Enter a 10-digit Indian mobile number." |
| `READING_TOO_LARGE` | reading ≥ 10^digits | "A {d}-digit meter reads at most {max}." |
| `METER_LOCKED` | meter has readings | "This meter already has readings. Record a meter replacement instead." |
| `FLAT_HAS_HISTORY` | delete with history | "This flat has history and can only be deactivated." |
| `FREE_PLAN_FLAT_LIMIT` | 31st flat on free plan | "The free plan allows 30 flats. The paid plan adds more flats, more blocks, phone sign-in, reminders, PDF and Excel export." |
| `NOT_A_JOINED_OWNER` | handover to a flat without a single joined owner | "Only an owner of this block who has joined the app can become block admin." |
| `INVALID_SETTING` | out-of-range setting | "{setting} must be between {min} and {max}." |
| `42501` (RLS) | not permitted | "You don't have permission to do this." |

### `audit_history(p_tables text[], p_row_id uuid, p_limit integer default 50) → table(id, table_name, action, created_at, actor_email, old_values, new_values)` (SECURITY DEFINER)
Change history of one row for the "Change history" lists (FR-029). Returns only entries the caller could read through the `audit_log` policy (block admin of the row's block or apartment admin of its apartment), adding the actor's email from `auth.users`. Owners, other blocks, other apartments and the super admin get no rows.

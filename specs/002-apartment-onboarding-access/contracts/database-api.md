# Contract: Database API (RPCs)

All RPCs are called through supabase-js `rpc()`. Errors use the existing `raise_app_error` codes mapped in `src/lib/errors.ts`. Role checks happen inside the database.

| RPC | Caller | Input | Result / rules |
|---|---|---|---|
| `create_apartment(name, address)` | super admin | name 1–120 chars, address required | New apartment id; sets the tracking start month to the current IST month and creates the `Main` block and settings rows |
| `assign_apartment_admin(apartment_id, email)` | super admin | | Creates or replaces the pending invitation; ends the previous admin's membership when the new one claims |
| `set_apartment_status(apartment_id, status)` | super admin | `active` or `suspended` | Audited; data untouched |
| `platform_overview()` | super admin | | `{apartments, blocks, flats, active_users}` |
| `list_apartments()` | super admin | | `id, name, address, status, plan, admin_email` only |
| `create_block(apartment_id, name)` | apartment admin | name 1–60, unique in apartment | Block id; settings row created |
| `rename_block(block_id, name)` | apartment admin | | Same uniqueness rule |
| `assign_block_admin(block_id, email)` | apartment admin | | Creates staff invitation, or promotes an existing joined owner of the block |
| `claim_staff_invitations()` | signed-in user | | Creates memberships for pending invitations matching the verified email |
| `my_scopes()` | signed-in user | | Active memberships in active apartments, with names; also `suspended_count` |
| `grant_support_access(apartment_id, hours)` | apartment admin | hours 1–72 | Support grant id; logs `granted` |
| `revoke_support_access(grant_id)` | apartment admin | | Ends it now; logs `revoked` |
| `support_access_log(apartment_id)` | apartment admin; super admin while active | | Log entries, newest first |
| `support_read_apartment(apartment_id)` | super admin with active grant | | Read-only blocks and flats summary; logs `used`; otherwise not allowed |
| `phone_signin_allowed(phone)` | Auth hook (service role) only | | Boolean |

Validation messages are plain language (for example "Hours must be between 1 and 72.").

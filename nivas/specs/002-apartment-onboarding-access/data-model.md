# Data Model: Apartment Onboarding and Access Management

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-12-24

Conventions follow [001 data-model](../001-flats-and-settings/data-model.md): uuid keys, `created_at`, money in paise, water in litres, `apartment_id` on every apartment-data table, RLS on every table.

## Changes to existing tables

| Table | Change |
|---|---|
| apartments | Allowed to be created only by `create_apartment` (super admin). `status` changes only by `set_apartment_status`. Adds `suspended_at timestamptz null`. |
| blocks | A `Main` block is created with every apartment. The last remaining block of an apartment cannot be deleted. |
| memberships | No schema change. Helper functions now ignore memberships of suspended apartments. |
| platform_admins | No change. Seeded outside the app. |

## New tables

### staff_invitations

| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id | uuid FK → apartments | required |
| block_id | uuid null, FK (apartment_id, block_id) → blocks | null for apartment admin; required for block admin |
| role | text | `apartment_admin` or `block_admin` |
| email | text not null | lowercased, format CHECK |
| status | text | `pending`, `accepted`, `cancelled`, `expired` |
| invited_by | uuid FK → auth.users | |
| sent_at, expires_at | timestamptz | `expires_at = sent_at + 7 days` |
| accepted_by, accepted_at | uuid, timestamptz null | |

Partial unique: one pending invitation per `(apartment_id, block_id, role)`. CHECK: `role='apartment_admin' ⇒ block_id is null`; `role='block_admin' ⇒ block_id not null`.

### support_access

| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id | uuid FK | required |
| granted_by | uuid FK → auth.users | an apartment admin of the apartment |
| hours | smallint not null | 1–72 |
| starts_at | timestamptz not null | default now() |
| expires_at | timestamptz not null | `starts_at + hours` |
| revoked_at | timestamptz null | early revoke |

Partial unique: one active grant per apartment (`revoked_at is null`, not expired is checked in the grant RPC, which first closes any expired row's effect by simply allowing a new one when `now() >= expires_at`).

Active means `revoked_at is null and now() < expires_at`; no scheduled job.

### support_access_log (append-only)

| Field | Type | Notes |
|---|---|---|
| id | bigint identity PK | |
| apartment_id | uuid | |
| support_access_id | uuid FK | |
| event | text | `granted`, `used`, `revoked` (expiry is derived from `expires_at`) |
| actor_id | uuid | grantor, super admin, or revoker |
| detail | jsonb null | for `used`: what was read |
| created_at | timestamptz | |

No UPDATE or DELETE for any app role. Visible to the apartment's admins and, while a grant is active, to the super admin.

## Derived objects

| Object | Purpose |
|---|---|
| `has_support_access(apartment_id)` | Platform admin and an active grant exists |
| `phone_signin_allowed(phone)` | True only for a known phone in an active `paid` apartment |
| `my_scopes()` | Caller's active memberships with apartment and block names |
| `platform_overview()` | Four counts, super admin only |

## State transitions

```text
Apartment: active --suspend--> suspended --reactivate--> active   (data never changes)
Staff invitation: pending --claim--> accepted | pending --resend--> pending
                  pending --past expires_at--> expired | pending --cancel/replace--> cancelled
Support grant: (none) --grant--> active --now >= expires_at--> ended
                                 active --revoke--> ended
```

## Relationships

```text
apartments 1─* blocks (Main by default)
apartments 1─* memberships *─1 auth.users
apartments 1─* staff_invitations
apartments 1─* support_access 1─* support_access_log
platform_admins (separate, platform level)
```

## Audit

The existing audit trigger is attached to `apartments`, `staff_invitations` and `support_access`. `support_access_log` is itself append-only.

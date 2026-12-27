# Data Model: Flats and Settings

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-12-24

Conventions: all IDs are `uuid` (default `gen_random_uuid()`); every table has `created_at timestamptz default now()` and, where rows change, `updated_at`. Money is `bigint` paise. Water is `integer` litres. Every table holding apartment data carries `apartment_id`, and block-scoped tables also carry `block_id` (kept consistent with the parent by composite foreign keys). RLS is enabled on every table.

## Foundation (minimal, extended by Feature 1) — see research R1–R3

### apartments
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| name | text | required, 1–120 chars |
| address | text | optional |
| plan | text | `free` \| `paid`, default `free` |
| status | text | `active` \| `suspended`, default `active` |

### blocks
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id | uuid FK → apartments | required |
| name | text | required; unique per apartment (case-insensitive); default block is `Main` |

Unique `(apartment_id, id)` for composite FKs.

### platform_admins
| Field | Type | Rules |
|---|---|---|
| user_id | uuid PK FK → auth.users | super admin |

`support_access` is **not** created in this feature; Feature 1 adds it together with logged super-admin reads (research R17).

### memberships
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → auth.users | required |
| apartment_id | uuid FK | required |
| block_id | uuid FK (apartment_id, block_id) → blocks | null only for `apartment_admin` |
| flat_id | uuid FK (block_id, flat_id) → flats | required for `owner`, null otherwise |
| role | text | `apartment_admin` \| `block_admin` \| `owner` |
| ended_at | timestamptz | null = active |

CHECKs: `role='apartment_admin' ⇒ block_id is null and flat_id is null`; `role='block_admin' ⇒ block_id not null and flat_id is null`; `role='owner' ⇒ block_id not null and flat_id not null`.
Partial unique index: `(user_id, flat_id) where role='owner' and ended_at is null`.
Partial unique index: `(block_id) where role='block_admin' and ended_at is null` — one active block admin per block (FR-030, research R21).

## Settings — research R4–R6, R15

### apartment_settings (1:1 with apartments, created with the apartment)
| Field | Type | Default | Rules |
|---|---|---|---|
| apartment_id | uuid PK FK | | |
| fixed_maintenance_paise | bigint not null | 100000 (₹1,000) | ≥ 0 |
| tanker_capacity_litres | integer not null | 10000 (10 KL) | 1–50000; entered in KL with at most 3 decimal places (whole litres) |
| tanker_rate_paise | bigint null | null ("not set") | ≥ 0 when set |
| meter_digits | smallint not null | 5 | 4–8 |
| billing_day | smallint not null | 1 | 1–28 |

### block_settings (1:1 with blocks, created with the block; all overrides start null)
| Field | Type | Rules |
|---|---|---|
| block_id | uuid PK, FK (apartment_id, block_id) → blocks | |
| apartment_id | uuid not null | |
| fixed_maintenance_paise | bigint null | null = inherit; ≥ 0 |
| tanker_capacity_litres | integer null | null = inherit; 1–50000, whole litres |
| tanker_rate_paise | bigint null | null = inherit; ≥ 0 |
| meter_digits | smallint null | null = inherit; 4–8 |
| billing_day | smallint null | null = inherit; 1–28 |

To keep FR-022 simple, an override of `tanker_rate_paise` can only be set to a value, not to "not set".

### effective_block_settings (view, `security_invoker = true`)
Per block: `apartment_id`, `block_id`, each setting as `coalesce(block, apartment)`, and `<setting>_overridden boolean` = block value is not null.

## Flats — research R7, R8, R11–R14

### flats
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| apartment_id, block_id | uuid | FK (apartment_id, block_id) → blocks |
| flat_number | text not null | trimmed, 1–20 chars; unique `(block_id, lower(btrim(flat_number)))` (FR-006) |
| owner_name | text not null | trimmed, 1–100 chars; visible to block members |
| is_active | boolean not null | default true (FR-009) |
| admin_transfer_pending | boolean not null | default false; set when an owner replacement removed the block admin who owned this flat; cleared when the flat's next owner claims (and becomes block admin) or on any handover in the block (FR-032, research R21) |

Unique `(block_id, id)` — target of the composite FK from `memberships (block_id, flat_id)`.
Trigger: free-plan limit 30 flats per apartment, counted under a lock on the apartment row (FR-011, R13).

### flat_owner_contacts (1:1 with flats; admin-only read) — FR-004
| Field | Type | Rules |
|---|---|---|
| flat_id | uuid PK FK → flats ON DELETE CASCADE | |
| apartment_id, block_id | uuid | copied from flat |
| email | text null | lowercased; basic format CHECK |
| mobile | text null | normalised `+91XXXXXXXXXX`, CHECK `^\+91[6-9][0-9]{9}$` |

### meters (1:1 with flats in this feature; Feature 4 adds replacements)
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| flat_id | uuid FK → flats ON DELETE CASCADE | unique while `replaced_at` is null |
| apartment_id, block_id | uuid | copied from flat |
| digits | smallint not null | 4–8; pre-filled from `effective_block_settings.meter_digits` |
| starting_reading | integer not null | `0 ≤ starting_reading < 10^digits` (FR-026) |
| locked_at | timestamptz null | set by Feature 4 on first reading; when set, `digits` and `starting_reading` are immutable (FR-027) |
| replaced_at | timestamptz null | reserved for Feature 4 |

Display: reading padded with leading zeros to `digits` (e.g. 1234 → `01234`); stored value is the integer litres.

### owner_invitations — FR-012–FR-016, research R9
| Field | Type | Rules |
|---|---|---|
| id | uuid PK | |
| flat_id | uuid FK → flats ON DELETE CASCADE | |
| apartment_id, block_id | uuid | copied from flat |
| email | text not null | lowercased |
| status | text not null | `pending` \| `accepted` \| `cancelled` \| `expired` |
| invited_by | uuid FK → auth.users | |
| sent_at | timestamptz not null | updated on resend |
| expires_at | timestamptz not null | `sent_at + 7 days` |
| accepted_by | uuid null | user who claimed |
| accepted_at | timestamptz null | |

Partial unique: one `pending` invitation per flat.

**Invitation state transitions**

```text
(none) --invite--> pending --sign-in with matching verified email--> accepted
pending --resend--> pending (sent_at, expires_at reset)
pending --now > expires_at--> expired (computed on read / on claim) --resend--> pending
pending --owner email changed / flat deleted--> cancelled
```

**Flat invitation status shown to admins (derived)**: `joined` if an active owner membership exists for the flat; else `invited` if a pending, unexpired invitation exists; else `invite expired` if the latest is expired; else `not invited`.

**Flat lifecycle**

```text
active --deactivate--> inactive --reactivate--> active
active/inactive (no history, meter not locked) --delete--> removed
```

**Block admin lifecycle (per block)**

```text
admin X --handover to joined owner of flat F--> admin = owner of F (X keeps owner memberships)
admin X --X's flat F replaced (FR-016)--> no admin, F.admin_transfer_pending = true
no admin --F's new owner claims--> admin = new owner of F (flag cleared)
no admin --handover by apartment admin--> admin = chosen owner (all flags in block cleared)
```

## Audit — research R16

### audit_log (append-only)
| Field | Type | Notes |
|---|---|---|
| id | bigint identity PK | |
| apartment_id | uuid | |
| block_id | uuid null | |
| table_name | text | |
| row_id | uuid | |
| action | text | `insert` \| `update` \| `delete` |
| actor_id | uuid null | `auth.uid()`; null for system jobs |
| old_values / new_values | jsonb | changed columns only on update |
| created_at | timestamptz | |

No UPDATE/DELETE for any app role. Triggers attached to: `apartment_settings`, `block_settings`, `flats`, `flat_owner_contacts`, `meters`, `owner_invitations`, `memberships`.

## Relationships

```text
apartments 1─1 apartment_settings
apartments 1─* blocks 1─1 block_settings
blocks 1─* flats 1─1 flat_owner_contacts
flats 1─* meters (one current)
flats 1─* owner_invitations
flats 1─* memberships(role=owner)
auth.users 1─* memberships
```

## Access summary

See [contracts/access-matrix.md](./contracts/access-matrix.md).

# Contract: Access Matrix (enforced by RLS, verified by pgTAP)

SA has no access to anything in this feature (research R17). Feature 1 adds logged, support-access-only reads.

"Own block" = the block of the row. AA = apartment admin of the row's apartment; BA = block admin of the row's block; Owner = active owner membership in the row's block; Other = any user without membership in that apartment/block (including admins of other blocks or apartments); SA = super admin.

| Resource | AA | BA | Owner | Other | SA |
|---|---|---|---|---|---|
| `apartment_settings` read | ✅ | ✅ | ✅ | ❌ | ❌ |
| `apartment_settings` write | ✅ | ❌ | ❌ | ❌ | ❌ |
| `block_settings` / `effective_block_settings` read | ✅ | ✅ | ✅ | ❌ | ❌ |
| `block_settings` write | ✅ | ✅ | ❌ | ❌ | ❌ |
| `flats` read | ✅ | ✅ | ✅ | ❌ | ❌ |
| `flats` insert/update/delete | ✅ | ✅ | ❌ | ❌ | ❌ |
| `flat_owner_contacts` read | ✅ | ✅ | ❌ | ❌ | ❌ |
| `flat_owner_contacts` write | ✅ | ✅ | ❌ | ❌ | ❌ |
| `meters` read | ✅ | ✅ | ✅ | ❌ | ❌ |
| `meters` write | ✅ | ✅ | ❌ | ❌ | ❌ |
| `owner_invitations` read/write | ✅ | ✅ | ❌ | ❌ | ❌ |
| `memberships` (owner) read | ✅ (apartment) | ✅ (block) | own rows only | ❌ | ❌ |
| `transfer_block_admin` (handover) | ✅ | ✅ (own block) | ❌ | ❌ | ❌ |
| `audit_log` read | ✅ (apartment) | ✅ (block) | ❌ | ❌ | ❌ |
| `audit_log` write | trigger only | trigger only | trigger only | ❌ | ❌ |

Each ❌ must be covered by at least one pgTAP test (Principle IX), including:
- Block A admin vs Block B (same apartment) — read and write.
- Apartment X admin vs Apartment Y — read and write.
- Owner insert/update/delete on every table.
- Owner select on `flat_owner_contacts` and `flat_admin_list` returns 0 rows.
- Ended owner membership (flat sold) has no access.
- Super admin reads and writes 0 rows on every table in this feature (support access arrives with logging in Feature 1).

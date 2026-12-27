# Contract: Access Matrix

✅ allowed, ❌ denied (each ❌ needs a pgTAP test), 🔒 allowed only under a condition.

| Object | Super admin | Apartment admin (own apt) | Block admin (own block) | Owner | Other apartment's users | Suspended apartment's users |
|---|---|---|---|---|---|---|
| apartments: name, address, status, plan | ✅ read | ✅ read | ✅ read | ✅ read | ❌ | ❌ |
| apartments: create, suspend, reactivate | ✅ via RPC | ❌ | ❌ | ❌ | ❌ | ❌ |
| blocks: read | ❌ (🔒 under grant) | ✅ | ✅ own block | ✅ own block | ❌ | ❌ |
| blocks: create, rename | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| staff invitations: create apartment admin | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| staff invitations: create block admin | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| memberships: read | ❌ | ✅ own apt | ✅ own block | ✅ self only | ❌ | ❌ |
| flats, residents, financial data | 🔒 grant, via logged RPC | ✅ | ✅ own block | ✅ read own block | ❌ | ❌ |
| `platform_overview()` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| support grant: create, revoke | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| support log: read | 🔒 while active | ✅ | ❌ | ❌ | ❌ | ❌ |
| support log: update or delete | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| phone OTP sign-in | n/a | 🔒 paid apartment | 🔒 paid apartment | 🔒 paid apartment | n/a | ❌ |

Time conditions to test: grant read works before `expires_at`, fails at and after it, fails after revoke, fails for a different apartment's grant, and fails for a non-platform-admin.

Other required cases: cross-apartment and cross-block reads and writes denied; owner cannot write; owner cannot read other owners' phone or email; reactivation restores identical data; suspension leaves rows unchanged.

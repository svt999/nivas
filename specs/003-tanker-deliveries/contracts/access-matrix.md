# Contract: Access Matrix

✅ allowed, ❌ denied (each ❌ needs a pgTAP test), 🔒 conditional.

| Action | Block admin (own block) | Apartment admin (own apt) | Owner (own block) | Other block's admin, same apartment | Other apartment's users | Super admin | Suspended apartment's users |
|---|---|---|---|---|---|---|---|
| Read deliveries and summary | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ direct; 🔒 summary only via logged support function with an active grant | ❌ |
| Add delivery | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ |
| Edit delivery | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ |
| Delete delivery | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ |
| Read history | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Change or delete history | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Change block defaults via a delivery | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

Required cases beyond the table:

- Any write to a closed month is refused for every role (use a test double for `month_is_closed`).
- A write cannot place a row in a different block or apartment than its block (composite key and RPC derivation).
- `apartment_id` supplied by a client is ignored.
- The summary function returns only the caller's visible rows (invoker rights).
- Grant time conditions: support summary works before `expires_at`, fails at and after it, after revoke, for another apartment's grant, and for non-super-admins.

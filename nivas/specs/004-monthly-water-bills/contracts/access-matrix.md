# Contract: Access Matrix

✅ allowed, ❌ denied (each ❌ needs a pgTAP test), 🔒 conditional.

| Action | Block admin (own block) | Apartment admin (own apt) | Owner of the flat | Other owner in the block | Other block's admin, same apartment | Other apartment's users | Super admin | Suspended apartment's users |
|---|---|---|---|---|---|---|---|---|
| Read readings and bills | ✅ all flats | ✅ all flats | ✅ own flat only | ❌ | ❌ | ❌ | ❌ direct; 🔒 bills only via logged support function with an active grant | ❌ |
| Save or change a reading | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Attach, replace, remove a photo | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View a photo | ✅ | ✅ | ✅ own flat | ❌ | ❌ | ❌ | ❌ | ❌ |
| Generate or regenerate bills | ✅ open month | ✅ open month | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Write a bill or reading directly in the table | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Read the audit history | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

Required cases beyond the table:

- Any write to a closed month is refused for every role (test double for `month_is_closed`), including the function paths and direct table writes.
- Derived values cannot be forged: direct INSERT or UPDATE of `litres_used`, `water_charge_paise` or `total_paise` is refused for all app roles.
- A photo path for another flat, block or month is refused by `set_reading_photo` and by the storage policy.
- An owner cannot read another owner's reading, bill or photo, nor owner phone or email.
- Grant time conditions for `support_read_bills`: works before `expires_at`, fails at and after it, after revoke, for another apartment's grant, and for non-super-admins.

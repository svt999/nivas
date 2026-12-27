# Contract: Access Matrix

Each cell must be proven by a pgTAP test (Principle IX).

| Action | Block admin (own block) | Apartment admin (own apt) | Owner (own block) | Admin of other block | Admin of other apt | Super admin, no grant | Super admin, active grant |
|---|---|---|---|---|---|---|---|
| Read expenses / AMC list / spending | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | totals only via support fn (logged) |
| Add / edit / delete expense | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Add / edit / delete AMC, mark paid/unpaid | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `update_amc_dates` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ (logged) |
| AMC reminders | ✅ | ✅ | empty | ❌ | ❌ | ❌ | ❌ |
| Read receipt photo | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Upload / delete receipt photo | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Any write in a closed month (except AMC start/end dates) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Read / change audit log | read via history fn | read | ❌ | ❌ | ❌ | ❌ | ❌ |

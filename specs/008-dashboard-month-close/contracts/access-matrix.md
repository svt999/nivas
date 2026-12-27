# Contract: Access Matrix

| Action | Block admin (own block) | Apartment admin | Owner | Other block / apartment admin | Super admin |
|---|---|---|---|---|---|
| Read month summary / report | ✅ | ✅ | ❌ | ❌ | read-only with active grant, logged |
| Set starting balance | ✅ (start month open) | ✅ | ❌ | ❌ | ❌ |
| Close month | ✅ | ✅ | ❌ | ❌ | ❌ |
| Add / edit / delete adjustment | ✅ (entry month open) | ✅ | ❌ | ❌ | ❌ |
| Read adjustments, close records | ✅ | ✅ | ❌ | ❌ | ❌ (snapshot via support summary) |
| Change any data dated in a closed month | ❌ | ❌ | ❌ | ❌ | ❌ |
| Update/delete a month_closes row | ❌ | ❌ | ❌ | ❌ | ❌ |
| Export Excel | paid plan only | paid plan only | ❌ | ❌ | ❌ |

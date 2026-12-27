# Contract: Screens

All screens: mobile-browser first, large tap targets, light and dark themes, one primary colour, plain language, at most 3 steps per task.

| Route | Who | Content | Key behaviours |
|---|---|---|---|
| `blocks/[blockId]/tankers/index` | block members | Month picker (previous, next), summary card, date-wise list, "Add delivery" for admins | Summary shows total tankers, total cost, total KL, average rate per tanker, cost per KL; dashes when empty; list rows show date, count × rate, capacity, vendor; owners see no add or edit controls |
| `blocks/[blockId]/tankers/new` | block admin | Date (default today, or the first day of the month if today is outside it), number of tankers, rate, capacity, vendor, optional note | Rate and capacity pre-filled and editable; date limited to the selected month; Save returns to the list |
| `blocks/[blockId]/tankers/[deliveryId]` | block admin | Same form with saved values, Delete with confirmation, change history | Closed month shows read-only values and "This month is closed"; history shows who, when, old and new |

Shared rules:

- The selected block comes from the scope switcher; switching block reloads the list and clears cached tanker data.
- Money and KL are formatted with the existing `formatPaise` and `formatKl`; the screens perform no arithmetic on money.
- Server error messages come from `userMessage()` using the codes in [database-api.md](./database-api.md).

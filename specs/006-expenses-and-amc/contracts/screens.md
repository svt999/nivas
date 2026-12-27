# Contract: Screens

All screens follow `docs/ui/hybrid-prototype.html` and use only theme tokens and `src/components/` (Principle X). Owners see the same lists without add/edit controls.

| Route | Who | Content | Steps |
|---|---|---|---|
| `blocks/[blockId]/expenses/index` | block members | Month picker; summary card (month total, per-category totals incl. Lift/Generator AMC); date-wise list (AMC items marked with a chip); "Add expense" button (admin) | — |
| `blocks/[blockId]/expenses/new` | admin | Category chips (6), amount, date (defaults to today if in month), note (required for Other), "Add receipt photo" (camera or gallery), Save | 1. open 2. fill 3. save |
| `blocks/[blockId]/expenses/[expenseId]` | admin edit, member view | Same form prefilled; receipt preview; Delete; change history | |
| `blocks/[blockId]/amc/index` | block members | Lift and Generator sections; each contract card: vendor, term, amount, status chip (Upcoming / Active / Ending soon / Ended) + Paid/Unpaid chip; "Add contract" (admin) | |
| `blocks/[blockId]/amc/new` | admin | Type (Lift/Generator), vendor, start, end (pre-filled start + 1 yr − 1 day), amount, note | 3 |
| `blocks/[blockId]/amc/[amcId]` | admin edit; super admin (grant) dates only | Edit fields; "Mark paid" dialog: payment date (default today); if after end date, shows pre-filled new start/end with explanation; "Mark unpaid"; Delete | |
| `blocks/[blockId]/block` (existing home) | admin | Reminder card(s): "Lift AMC with {vendor} ends on {date} – {n} days left" → opens contract; Quick-action tiles gain "Expenses" and "AMC" | |

Empty states: "No expenses for {month} yet." / "No contracts yet. Add your lift or generator AMC."
Errors: messages from [database-api.md](./database-api.md#error-codes) via `src/lib/errors.ts`.

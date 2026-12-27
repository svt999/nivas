# Contract: Screens

Theme tokens and shared components only (Principle X). Every screen works in a mobile browser.

| Route | Who | Content |
|---|---|---|
| `blocks/[blockId]/dashboard?month=` | admin | MonthPicker; status chip Open / Closed on [date] by [admin]; SummaryCard "Closing balance"; Money card (opening, collected, spent, adjustments, closing); Billing card (billed, collected, pending) + Unpaid flats card (flat, due, status chip); Spending card by category incl. Tankers; Tankers card (count, avg rate, cost per KL); Water card (delivered, used, difference and %, or "Used X KL more than delivered"); Adjustments list with Add/Edit/Delete (open months); "Close month" button (open months). If no starting balance: StartingBalanceForm card first. |
| Close month dialog | admin | Shows the closing figures, warnings in words (waiting payments, out-of-date bills, flats without reading), blocker message if any; Confirm "Close [Month]". |
| Adjustment dialog | admin | Amount (₹, may start with −), reason, "Corrects month" (optional, YYYY-MM). |
| `/reports` (Reports tab) | admin | From/To months (default last 12); table-like list: one row per month with billed, collected, pending, spent, tankers, avg rate, cost/KL, opening, closing, Closed chip; totals row; "Export to Excel" (paid) or paid-plan explanation (free). Tapping a row opens that month's dashboard. |
| Admin Home | admin | Summary card tap and a "Month dashboard" row open the dashboard for the current month. |

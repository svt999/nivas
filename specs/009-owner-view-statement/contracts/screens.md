# Contract: Screens

Theme tokens and shared components only. Every screen works in a mobile browser.

| Route | Who | Content |
|---|---|---|
| Owner Home (`/`) | owner | Payment-details notice (007); for each owned flat a BillPaymentCard (latest bill, due, status, Pay via UPI, I have paid); four tiles. |
| `blocks/[blockId]/billing/bills` (Bills tab) | owner | MonthPicker; "Month still open – figures may change" or "Closed"; own flat card(s) first with "Download statement"; list of every flat: flat number, "15,000 L · 15 KL", water, maintenance, total. |
| `blocks/[blockId]/block` (Block tab) | owner | MonthPicker; SummaryCard closing balance (or "Not available yet"); Money (collected, spent, adjustments total); Spending by category; Tankers card (count, avg rate, cost per KL) + entries by date (date, count × rate, capacity); Expenses list (date, category, amount, note, receipt link); AMC status (type, vendor, end date, chip Active / Ending soon / Ended / Upcoming). |
| `blocks/[blockId]/pay/history` | owner | My payments: newest first, flat · bill month, date, method, amount, reference, status chip, reason. Linked from the Pay screen. |
| Statement | owner | Button on own bill card; paid → PDF downloads/shares; free → paid-plan message. |

# Contract: Database API

All functions are read-only, SECURITY DEFINER, and refuse with `42501` / `NOT_ALLOWED` when the access check fails.

| Function | Caller | Result |
|---|---|---|
| `owner_block_bills(block_id, month)` | any member of the block (owners and admins) | OwnerBillRow[] sorted by flat number. |
| `owner_block_accounts(block_id, month)` | any member of the block | OwnerAccounts JSON. |
| `my_payment_history(block_id)` | any member (returns only the caller's own flats' payments; empty for admins without flats) | PaymentHistoryRow[] newest first, max 200. |
| `my_statement(flat_id, month)` | owner of the flat | Statement JSON; `NOT_FOUND` when the flat has no bill that month. |
| `my_bill_payments(block_id, month)` (007) | owner | Reused for owner home. |
| `list_amc_contracts(block_id)` (006), `block_month_spending_items` (006), `tanker_deliveries` select (003) | members | Reused. |

New client message: `PDF_PAID_PLAN` — "PDF statements are part of the paid plan, along with more blocks and flats, phone sign-in, reminders and Excel export."

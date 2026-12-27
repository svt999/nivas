# Research: Owner View and Monthly Statement

## R1. Owner bills through a definer function, not the bills table

- **Decision**: `owner_block_bills(block, month)` (SECURITY DEFINER) checks `is_block_member(block)` and returns flat number, litres used, water charge, fixed maintenance and total for every bill of the month — no owner name, contacts or payment status. The `bills` RLS (admin or own flat) is unchanged.
- **Rationale**: Owners may see every flat's bill (constitution III/IV wording), while the function controls exactly which columns leave the database.
- **Alternatives**: Widen `bills_select` to members (would also expose ids/readings joins and make it harder to keep names out).

## R2. Owner accounts reuse the admin summary minus private parts

- **Decision**: `owner_block_accounts(block, month)` returns `month_summary_any(...)` with `unpaid_flats` and `pending_paise` removed, keeping collected, spent, spent by category, tanker figures, water, adjustments total, opening/closing, balance_started, is_closed (closed_by email removed).
- **Rationale**: Same numbers as the dashboard (SC-002) with one definition; owners don't learn who hasn't paid.

## R3. Reused sources

- Tanker entries: `tanker_deliveries` (member select policy, feature 003).
- Expenses: `block_month_spending_items` (members; receipts via the receipts bucket).
- AMC status: `list_amc_contracts` (members).
- Owner home: `my_bill_payments` + `BillPaymentCard` (feature 007).

## R4. PDF on the device

- **Decision**: `my_statement(flat, month)` returns one JSON object with everything printed. `statement.ts` turns it into sections of label/value lines (pure, unit-tested). `pdf.ts`: web → jsPDF A4 portrait, Helvetica, text lines; file name `{flat}-{YYYY-MM}-statement.pdf`; download via `doc.save()`, and on mobile browsers that support it, `navigator.share({ files })` first. Native (later) → HTML from the same lines → `expo-print` `printToFileAsync` → `expo-sharing`.
- **Rationale**: Real PDF file in every browser, free, no server. jsPDF's standard fonts lack "₹", so amounts print as "Rs 3,100.00" (Indian grouping).
- **Alternatives**: `expo-print` on web (print dialog only); server-side PDF via Edge Function (cost, complexity); pdf-lib (lower-level, more code).

## R5. Paid-plan gate for PDF

- **Decision**: `my_statement` returns `can_download = (apartments.plan = 'paid')`. Free plans see the paid-plan explanation. Same reasoning as feature 008 R7: the PDF contains only data the owner can already see.

## R6. Payment history

- **Decision**: `my_payment_history(block)` returns the caller's own flats' payments in the block (via `is_flat_owner`), newest first, with flat number and bill month; no limit beyond 200 rows.

## R7. Navigation

- **Decision**: Bills tab (owner) → month picker + every flat's bills, own flat highlighted, with "Download statement" for each own flat. Block tab → month accounts. Pay screen gets a "My payments" link → `pay/history`. Owner home keeps the four tiles and replaces the summary card with the bill-payment card(s).

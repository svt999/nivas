# Feature Specification: Block Dashboard, Balance and Month Close

**Feature Branch**: `008-dashboard-month-close`
**Created**: 2026-12-27
**Status**: Draft
**Input**: User description: "Everything in this feature belongs to the selected block. The admin dashboard shows, for each month: total billed, total collected, pending amount with the list of unpaid flats, total spent by category including tankers, number of tankers, average rate per tanker, cost per KL, opening balance, closing balance, and the difference between water delivered by tankers and total water used by all flats. Closing balance is opening plus collected minus spent, and becomes the next month's opening balance. The admin can close a month after review; a closed month cannot be edited, and corrections are made as adjustment entries in an open month. The admin can see a month-by-month report of collections and tanker rates and export it to Excel."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin sees the month at a glance (Priority: P1)

The block admin opens the dashboard for a month and sees, on one screen: total billed, total collected, pending amount with the list of flats that still owe money, spending by category (including tankers), number of tankers, average rate per tanker, cost per KL, opening balance, closing balance, and how much water the tankers delivered compared with the water all flats used.

**Why this priority**: This is the admin's main monthly review and the basis for closing the month. Every figure already exists in earlier features; this story brings them together and adds the balance.

**Independent Test**: With bills, payments, tankers and expenses for November 2026, open the dashboard for November and check every figure against hand-calculated values.

**Acceptance Scenarios**:

1. **Given** November bills totalling ₹48,000 and verified payments in November of ₹40,000, **When** the admin opens November, **Then** billed shows ₹48,000, collected ₹40,000, pending ₹8,000, and the unpaid flats are listed with what each still owes.
2. **Given** November tankers costing ₹30,600 (23 tankers, 230 KL) and expenses of ₹15,000, **When** the admin opens November, **Then** spent shows ₹45,600 split by category with Tankers as its own line, 23 tankers, average rate ₹1,330.43 and cost per KL ₹133.04.
3. **Given** an opening balance of ₹10,000, **When** the admin opens November, **Then** closing balance shows ₹10,000 + ₹40,000 − ₹45,600 = ₹4,400.
4. **Given** tankers delivered 230,000 L and the flats used 212,500 L in total, **When** the admin opens November, **Then** the water section shows delivered 230 KL, used 212.5 KL and a difference of 17.5 KL (7.6% unaccounted).
5. **Given** an owner, **When** they try to open the dashboard, **Then** they are refused.

---

### User Story 2 - Balance carries forward month to month (Priority: P1)

The closing balance of each month becomes the opening balance of the next. For the first month the block uses the app, the admin enters a starting balance (the money the association already holds).

**Why this priority**: Without a correct running balance the dashboard cannot be trusted, and month close depends on it.

**Independent Test**: Set a starting balance for October, add data for October and November, and check November's opening equals October's closing.

**Acceptance Scenarios**:

1. **Given** a starting balance of ₹10,000 set for October 2026, **When** October closes with collected ₹50,000 and spent ₹45,000, **Then** October's closing is ₹15,000 and November's opening is ₹15,000.
2. **Given** no starting balance has been set, **When** the admin opens the dashboard, **Then** the app asks for the starting balance and month, and shows the balance as "Not set" until it is entered.
3. **Given** months with no activity between two active months, **When** the admin opens the later month, **Then** the balance carries through the empty months unchanged.
4. **Given** the starting month has been closed, **When** the admin tries to change the starting balance, **Then** the change is refused.

---

### User Story 3 - Admin closes a month (Priority: P1)

After reviewing a month the admin closes it. Once closed, nothing in that month can change: readings, bills, tankers, expenses, AMC payments, and payment verifications dated in that month. The closing figures are saved as they were at the moment of closing.

**Why this priority**: Closing protects the records owners have been shown and is required by earlier features, which already refuse changes to closed months.

**Independent Test**: Close November; try to add a tanker, an expense, a reading, a cash payment and an undo dated in November; all are refused. Change something in December; November's saved figures stay the same.

**Acceptance Scenarios**:

1. **Given** November is open and October is closed, **When** the admin reviews November and taps Close month, **Then** the app asks for confirmation, shows the figures being saved, and November becomes closed.
2. **Given** November is closed, **When** anyone tries to add, change or delete anything dated in November (tanker, reading, bill, expense, AMC payment, payment verification or cash), **Then** it is refused with "This month is closed and can't be changed."
3. **Given** October is still open, **When** the admin tries to close November, **Then** the app refuses and asks them to close October first.
4. **Given** November has payments waiting for verification or flats with readings but no current bill, **When** the admin opens Close month, **Then** the app warns about them, and the admin can still close.
5. **Given** November is closed, **When** the admin views it, **Then** the dashboard shows the figures saved at closing and a "Closed on [date] by [admin]" note.

---

### User Story 4 - Corrections as adjustment entries (Priority: P2)

When a mistake is found in a closed month, the admin records an adjustment entry in an open month: an amount added to or taken from the balance, with a required reason and a reference to the closed month it corrects.

**Why this priority**: Mistakes happen; this keeps closed months untouched while letting the balance become correct.

**Independent Test**: With November closed, add a −₹500 adjustment in December referring to November; December's closing balance drops by ₹500 and November's figures do not change.

**Acceptance Scenarios**:

1. **Given** December is open, **When** the admin adds an adjustment of −₹500 with the reason "Electricity bill entered twice in Nov" referring to November, **Then** December's dashboard shows an Adjustments line of −₹500 and closing balance falls by ₹500.
2. **Given** an adjustment without a reason or with ₹0, **When** the admin saves, **Then** it is refused.
3. **Given** December is closed, **When** the admin tries to add, change or delete an adjustment dated in December, **Then** it is refused.
4. **Given** an owner, **When** they open the dashboard or adjustments, **Then** they are refused.

---

### User Story 5 - Month-by-month report and Excel export (Priority: P3)

The admin sees a table with one row per month: billed, collected, pending, spent, tankers count, average tanker rate, cost per KL, opening and closing balance. They can export the table to an Excel file.

**Why this priority**: Useful for annual general meetings and audits, but not needed for the monthly routine.

**Independent Test**: With six months of data, open the report, compare each row with the dashboard for that month, export, and open the file in a spreadsheet app.

**Acceptance Scenarios**:

1. **Given** data from July to December 2026, **When** the admin opens the report for that range, **Then** there is one row per month, each matching that month's dashboard, and a totals row for billed, collected and spent.
2. **Given** a paid-plan apartment, **When** the admin taps Export to Excel, **Then** an .xlsx file with the same rows and columns is saved or shared, with amounts as numbers in rupees and the month as text.
3. **Given** a free-plan apartment, **When** the admin taps Export to Excel, **Then** the app explains that Excel export is part of the paid plan instead of failing.
4. **Given** the app running in a mobile or desktop browser, **When** the admin exports, **Then** the file downloads.

---

### Edge Cases

- A month with bills but no tankers: tanker count 0, average rate and cost per KL show "–" (not ₹0).
- Water used greater than water delivered (negative difference): shown as "Used 12 KL more than delivered", not as a loss.
- Payments for an older bill collected this month count in this month's collected; pending is about this month's bills only.
- An overpayment makes a flat's pending ₹0, never negative; the extra is still counted in collected.
- Bills regenerated after payments changed the total: pending uses the current bill total.
- The super admin opens a block's dashboard: only with active support access, read-only, and logged.
- Closing the first month: needs the starting balance set first.
- Re-opening a closed month is not possible in this feature (see Assumptions).
- An AMC marked paid in an open month whose contract started in a closed month: allowed (payment date decides).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The dashboard MUST be per block and per month, available to the block admin and the apartment admin only.
- **FR-002**: Total billed MUST be the sum of the block's bill totals for the month.
- **FR-003**: Total collected MUST be the sum of verified payments (UPI and cash) whose payment date is in the month, for any bill.
- **FR-004**: Pending MUST be, for the month's bills, the sum of each bill's amount still due (never below zero per bill), with the list of flats that still owe and how much.
- **FR-005**: Spent MUST be the sum of tanker cost, expenses and paid AMCs in the month, shown by category with tankers as a separate category.
- **FR-006**: The dashboard MUST show tanker count, average rate per tanker and cost per KL as already calculated for the month (feature 003).
- **FR-007**: The dashboard MUST show water delivered by tankers, water used by all flats (from the month's bills), the difference and the difference as a percentage of delivered.
- **FR-008**: Closing balance MUST equal opening balance + collected − spent + adjustments; opening balance MUST equal the previous month's closing balance, or the starting balance for the first month.
- **FR-009**: The admin MUST set a starting balance (any amount, may be negative) and the month it applies to, once per block; it can be changed only while that month is open.
- **FR-010**: The admin MUST be able to close a month only when the previous month (from the starting month onward) is closed; closing asks for confirmation and warns about waiting payments and out-of-date bills.
- **FR-011**: Closing MUST save a snapshot of every dashboard figure with who closed it and when; a closed month's dashboard MUST show the snapshot.
- **FR-012**: A closed month MUST refuse every change to data dated in it: readings, bills, tankers, expenses, AMC payments, payments (verify, undo, cash) and adjustments.
- **FR-013**: Closing is final in this feature; there is no re-open.
- **FR-014**: The admin MUST be able to add, edit and delete adjustment entries in an open month, each with a signed amount (not zero), a required reason (up to 300 characters) and optionally the closed month it corrects.
- **FR-015**: Month close, adjustments and starting balance changes MUST be recorded in the audit log.
- **FR-016**: The report MUST list one row per month for a chosen range (default: last 12 months) with billed, collected, pending, spent, tankers, average rate, cost per KL, opening and closing, plus a totals row.
- **FR-017**: Excel export MUST produce an .xlsx file with the report's rows, available only to paid-plan apartments; free-plan apartments see an explanation of the paid plan.
- **FR-018**: All money MUST be calculated from whole paise and rounded only for display.
- **FR-019**: Owners MUST NOT see the dashboard, adjustments or report; the super admin MAY read them only with active support access, and each read is logged.
- **FR-020**: Every screen MUST work in a mobile browser; export MUST work in a browser.

### Key Entities

- **Block balance start**: the starting balance and its month for a block.
- **Month close**: a closed month for a block, with the saved figures, who closed it and when.
- **Adjustment entry**: a signed amount in an open month with a reason and optionally the closed month it corrects.
- **Month summary** (calculated, not stored for open months): billed, collected, pending and unpaid flats, spent by category, tanker figures, water delivered and used, opening, adjustments, closing.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every dashboard figure matches a hand calculation from the same data to the paisa in all test scenarios.
- **SC-002**: For any sequence of months, each month's opening balance equals the previous month's closing balance in 100% of checks.
- **SC-003**: After a month is closed, 100% of attempted changes dated in it (across all seven kinds of data) are refused, and its saved figures never change.
- **SC-004**: An admin can review and close a month in under 2 minutes.
- **SC-005**: The exported Excel file opens in common spreadsheet apps and its rows match the on-screen report exactly.
- **SC-006**: Owners, other blocks' admins and other apartments' admins can read none of the dashboard, adjustment or report data.

## Assumptions

- "Spent" includes tankers (by delivery date), expenses (by expense date) and paid AMCs (by payment date), matching earlier features.
- "Collected" counts verified payments by payment date, so money for an older bill counts when it was received.
- Pending covers only the selected month's bills; older unpaid bills appear in their own month.
- Water used is the sum of litres used on the month's bills; delivered is the month's tanker litres.
- Closing is final; re-opening (for example by the super admin) can be added later if needed.
- Months must be closed in order starting from the starting-balance month; months before the starting month are outside the balance.
- Excel export is a paid-plan feature (per the product plan table); the plan check uses the apartment's existing plan setting. Feature 9 will add the plan management screens.
- The existing "is this month closed" check used by features 004–007 is switched on by this feature; no earlier rules change.
- Adjustments change only the balance; they do not change billed, collected or spent.

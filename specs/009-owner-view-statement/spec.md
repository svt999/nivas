# Feature Specification: Owner View and Monthly Statement

**Feature Branch**: `009-owner-view-statement`
**Created**: 2026-12-27
**Status**: Draft
**Input**: User description: "Everything in this feature belongs to the owner's selected block and is read-only. The owner home screen shows their current bill, due amount, payment status and the Pay via UPI button. Owners can see, for each month, every flat's bill with flat number, usage in litres and KL, water charge, fixed maintenance and total, without phone numbers or emails. Owners can see the block's total collected, total spent, date-wise tanker entries with rates, number of tankers, average rate per tanker, cost per KL, list of expenses, AMC status and remaining balance. Owners see their own payment history and can download the monthly statement as a PDF to share."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner home shows what I owe and lets me pay (Priority: P1)

When an owner opens the app, the home screen shows their latest bill, the amount still due, the payment status, and a Pay via UPI button that works exactly like the Pay screen.

**Why this priority**: This is what most owners open the app for every month.

**Independent Test**: An owner with an unpaid ₹3,100 November bill opens the app and sees ₹3,100 due, "Unpaid" and Pay via UPI; after the admin verifies a payment, home shows "Paid" and no Pay button.

**Acceptance Scenarios**:

1. **Given** an unpaid November bill of ₹3,100, **When** the owner opens home, **Then** they see the November bill total, ₹3,100 due, status "Unpaid" and a Pay via UPI button.
2. **Given** a payment waiting for verification, **When** the owner opens home, **Then** status shows "Waiting for verification" and Pay via UPI is hidden.
3. **Given** the bill is fully paid, **When** the owner opens home, **Then** status shows "Paid" and Pay via UPI is hidden.
4. **Given** an owner of two flats in the block, **When** they open home, **Then** they see each flat's bill and status.
5. **Given** no bill yet, **When** the owner opens home, **Then** they see "No bill has been generated yet."

---

### User Story 2 - Every flat's bill for a month (Priority: P1)

Owners can pick a month and see every flat's bill in the block: flat number, water used (litres and KL), water charge, fixed maintenance and total. No names of other owners, phone numbers or emails are shown.

**Why this priority**: Transparency between owners is the main reason the association adopts the app.

**Independent Test**: For November, an owner sees one row per billed flat with the same figures the admin sees, and no other owner's contact details appear anywhere.

**Acceptance Scenarios**:

1. **Given** November bills for 12 flats, **When** an owner opens Bills for November, **Then** they see 12 rows sorted by flat number with usage (e.g. "15,000 L · 15 KL"), water charge, fixed maintenance and total.
2. **Given** an owner in block A, **When** they try to see block B's bills, **Then** nothing is shown.
3. **Given** any owner, **When** they view other flats' bills, **Then** no phone number, email or owner name of another flat is visible or returned.
4. **Given** a month with no bills, **When** an owner opens it, **Then** they see "No bills for this month yet."

---

### User Story 3 - Block accounts for a month (Priority: P2)

Owners can see, for a month: total collected, total spent, date-wise tanker entries with count, rate and capacity, number of tankers, average rate per tanker, cost per KL, the list of expenses, the status of the lift and generator AMCs, and the remaining (closing) balance.

**Why this priority**: Shows owners where their money goes; builds trust. Less frequent than paying.

**Independent Test**: For November, an owner's Block screen shows the same collected, spent, tanker figures, expense list and balance as the admin dashboard, and every tanker entry by date.

**Acceptance Scenarios**:

1. **Given** November data, **When** an owner opens Block for November, **Then** they see collected, spent and closing balance matching the admin dashboard.
2. **Given** 4 tanker entries in November, **When** the owner views tankers, **Then** each entry shows date, number of tankers, rate per tanker and capacity, with totals: number of tankers, average rate and cost per KL.
3. **Given** November expenses, **When** the owner views expenses, **Then** each shows date, category, amount and note, and receipt photos can be opened.
4. **Given** a lift AMC active until March 2027 and a generator AMC ending in 20 days, **When** the owner views AMC status, **Then** they see vendor, end date and status (Active / Ending soon / Ended) for each.
5. **Given** the block has no starting balance yet, **When** an owner views the balance, **Then** it shows "Not available yet" rather than a wrong number.
6. **Given** an owner, **When** they view block accounts, **Then** they do not see the list of unpaid flats or adjustments' internal details beyond the total adjustment amount.

---

### User Story 4 - My payment history (Priority: P2)

Owners see all payments for their flat(s): date, method (UPI or cash), amount, UPI reference, status and rejection reason, newest first, across all months.

**Why this priority**: Owners need proof of what they paid.

**Independent Test**: An owner with three payments over two months sees all three with correct statuses; another owner's payments never appear.

**Acceptance Scenarios**:

1. **Given** payments in October and November, **When** the owner opens My payments, **Then** they see every payment newest first with month of the bill, date, method, amount, reference and status.
2. **Given** a rejected payment, **When** shown, **Then** the rejection reason is visible.
3. **Given** another owner's payments, **When** this owner views history, **Then** none appear.

---

### User Story 5 - Monthly statement PDF (Priority: P3)

The owner downloads a PDF statement for a month for their flat: block and flat, bill breakdown, payments against that bill, amount due, and a block summary (collected, spent, tanker figures, closing balance). They can save or share it.

**Why this priority**: Useful for records and sharing on messaging apps, but not needed to pay.

**Independent Test**: Download November's statement; the PDF opens and its figures match the app screens.

**Acceptance Scenarios**:

1. **Given** a paid-plan apartment and a November bill, **When** the owner taps Download statement, **Then** a PDF named for the flat and month is produced with the bill breakdown, payments, due amount and block summary.
2. **Given** the app in a mobile browser, **When** the owner downloads, **Then** the browser downloads or opens the PDF so it can be shared.
3. **Given** a free-plan apartment, **When** the owner taps Download statement, **Then** the app explains that PDF statements are part of the paid plan.
4. **Given** a month without a bill for the flat, **When** the owner opens the statement option, **Then** it is not offered.

---

### Edge Cases

- Owner of flats in two blocks: everything follows the selected block; switching block changes all screens.
- A bill regenerated after a statement was downloaded: the next download shows the new figures; old PDFs are not tracked.
- A flat with no bill in the month (inactive or no reading): not shown in the month's list.
- Month not closed yet: figures are marked "Month still open – figures may change".
- A closed month: shows the figures saved at closing.
- Expense receipts: owners can open them (feature 006 already allows block members).
- Owner with no flat in the block (membership ended): sees nothing.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Everything in this feature MUST be read-only for owners and limited to the selected block.
- **FR-002**: Owner home MUST show, per owned flat in the block, the latest bill total, amount due, payment status and Pay via UPI (hidden when nothing is due or a payment is waiting), reusing feature 007 behaviour.
- **FR-003**: Owners MUST be able to see every flat's bill for a chosen month with flat number, litres used, KL used, water charge, fixed maintenance and total.
- **FR-004**: Other flats' owner names, phone numbers and emails MUST NOT be returned to owners by any data source used in this feature.
- **FR-005**: Owners MUST be able to see for a month: total collected, total spent, closing balance (or "Not available yet"), tanker entries by date (count, rate, capacity), number of tankers, average rate per tanker and cost per KL.
- **FR-006**: Owners MUST be able to see the month's expenses (date, category, amount, note, receipt) and the current status of each AMC (type, vendor, start, end, status).
- **FR-007**: Owners MUST NOT see the unpaid-flats list, per-flat payment status of other flats, adjustment reasons, or audit history.
- **FR-008**: Owners MUST see their own payment history across months, newest first, with bill month, payment date, method, amount, UPI reference, status and reason.
- **FR-009**: Owners MUST be able to download a monthly statement PDF for each of their flats that has a bill in the month; generated on the device, works in mobile browsers, and can be shared.
- **FR-010**: PDF statements MUST be offered only to paid-plan apartments; free-plan apartments see an explanation of the paid plan.
- **FR-011**: For open months the screens MUST say the figures may still change; closed months MUST show the figures saved at closing.
- **FR-012**: All money and water figures MUST come from server calculations in whole paise and litres; the client only formats them.
- **FR-013**: Admins MUST also be able to use these owner views for flats they own.

### Key Entities

- **Block month bill list (owner view)**: per flat number: litres used, water charge, fixed maintenance, total.
- **Block month accounts (owner view)**: collected, spent, adjustments total, closing balance, tanker totals and entries, expenses, AMC status.
- **Owner payment history**: the owner's own payments.
- **Monthly statement**: a PDF for one flat and month, produced on the device.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An owner can see what they owe and start paying within 2 taps from opening the app.
- **SC-002**: Every figure on owner screens matches the admin dashboard and bill sheet for the same month in 100% of test cases.
- **SC-003**: In automated checks, owners receive zero other-owner names, phone numbers or emails, and zero data from other blocks or apartments.
- **SC-004**: A monthly statement PDF is produced in under 5 seconds on a mid-range phone browser and opens in common PDF viewers.
- **SC-005**: Owners make zero changes through this feature (all write attempts refused).

## Assumptions

- The owner "Block" tab (existing) becomes the block accounts screen; the "Bills" tab shows every flat's bills by month; "My payments" is reachable from the Pay screen and Bills tab.
- "Remaining balance" is the month's closing balance from feature 008; before a starting balance exists it is "Not available yet".
- Collected and spent shown to owners are the same totals as the admin dashboard; owners see the adjustments total only (it affects the balance) but not the reasons.
- Other flats' owner names are treated like contact details and hidden, to be safe; flats are identified by flat number only.
- PDF statements are a paid-plan feature (product plan table); feature 010 (notifications and plans) adds the plan management screens.
- The statement is in English with Indian number formatting, like the rest of the app.

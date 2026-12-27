# Feature Specification: Block Expenses and Annual Maintenance Contracts (AMC)

**Feature Branch**: `006-expenses-and-amc`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Everything in this feature belongs to the selected block, and only that block's admin can change it. The admin records expenses with a category (common electricity, watchman salary, mops, phenyl, repairs, other), amount, date, note and an optional receipt photo. The admin records yearly maintenance contracts for the lift and generator with vendor, start date, end date and amount, and marks them as paid; a paid AMC counts as an expense in that month. The app reminds the admin 30 days before a contract ends."

## Clarifications

### Session 2026-12-27

- Q: Is the AMC payment date the same as the contract start date? → A: No. They are separate dates; the paid amount counts toward the month of the payment date, which may be before, on or after the start date.
- Q: What happens when an AMC is paid after its end date (late renewal)? → A: The contract term starts from the payment date. When marking paid with a payment date after the end date, the app pre-fills start = payment date and end = one year later minus one day; the admin can adjust before saving.
- Q: Can contract dates be corrected after recording (e.g., payment made but entered in the app late)? → A: Yes. The block admin, the apartment admin, and the platform (super) admin can edit an AMC's start date, end date and payment date. The super admin can do so only while an active support-access grant exists (constitution Principle V); every edit is logged with old and new values.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Record a block expense (Priority: P1)

The block admin pays for something on behalf of the block (the common electricity bill, the watchman's salary, mops, phenyl, a repair or anything else). They open Expenses for the selected block and month, tap Add expense, choose a category, enter the amount, the date, an optional note and optionally attach a photo of the receipt, and save. The expense appears in the month's date-wise list and the month's totals by category update.

**Why this priority**: Expenses are the "spent" side of the block's balance. Without them the association cannot show owners where the money went, and later features (balance, month close, owner view) cannot work.

**Independent Test**: As a block admin, add expenses in several categories for one month and confirm the list, the per-category totals and the month total are correct; as an owner of the same block, confirm the list is visible but cannot be changed.

**Acceptance Scenarios**:

1. **Given** a block admin viewing December 2026 for Block A, **When** they add a "Watchman salary" expense of Rs 12,000 dated 5 December 2026 with note "December salary", **Then** it appears in the list and the "Watchman salary" total and month total each increase by Rs 12,000.
2. **Given** a block admin adding an expense, **When** they attach a receipt photo, **Then** the photo is saved with the expense and can be opened from the expense later.
3. **Given** a block admin adding an expense, **When** the amount is zero or negative, the date is outside the selected month, or no category is chosen, **Then** saving is blocked with a plain-language message.
4. **Given** an existing expense in an open month, **When** the admin edits its amount or deletes it, **Then** the change is saved and logged with who made it, when, and the old and new values.
5. **Given** an owner in Block A, **When** they view Block A's expenses, **Then** they see the list and totals but have no way to add, edit or delete, and any direct attempt is refused.

---

### User Story 2 - Record a lift or generator AMC and mark it paid (Priority: P2)

The block admin records each yearly maintenance contract: whether it is for the lift or the generator, the vendor, start date, end date and amount. When the block pays the vendor, the admin marks the contract as paid and enters the payment date. The paid amount then counts as an expense in the month of payment, shown under its own category ("Lift AMC" or "Generator AMC") alongside the other expenses.

**Why this priority**: AMCs are the largest occasional costs for a block. They must be tracked separately (they have a term and a renewal) but must also flow into the month's spending so the balance is right.

**Independent Test**: Add a lift AMC, mark it paid in a given month, and confirm the month's expenses and totals include it exactly once; unmark it and confirm it disappears from that month's spending.

**Acceptance Scenarios**:

1. **Given** a block admin, **When** they add a Lift AMC with vendor "ABC Elevators", start 1 January 2027, end 31 December 2027, amount Rs 36,000, **Then** the contract is listed as "Unpaid" and does not count as an expense yet.
2. **Given** that unpaid contract, **When** the admin marks it paid with payment date 10 January 2027, **Then** it shows "Paid on 10 Jan 2027" and January 2027's expenses include Rs 36,000 under "Lift AMC".
3. **Given** a paid AMC whose payment month is still open, **When** the admin marks it unpaid (for example, it was marked by mistake), **Then** the Rs 36,000 is removed from that month's spending and the change is logged.
4. **Given** a contract, **When** the end date is on or before the start date or the amount is zero or negative, **Then** saving is blocked with a plain-language message.
5. **Given** a contract ending soon, **When** the admin renews it, **Then** they add a new contract record for the next term and the old contract stays in history unchanged.

---

### User Story 3 - Reminder before a contract ends (Priority: P3)

The block admin sees a reminder when a lift or generator contract will end within the next 30 days, so they can arrange renewal in time. The reminder names the contract type, vendor and end date and shows how many days are left. It stays visible until the contract ends or a newer contract of the same type that starts after it is recorded.

**Why this priority**: Missing a renewal can leave the lift or generator without service, but the reminder is only useful once contracts are being recorded.

**Independent Test**: Record a generator AMC ending 20 days from today and confirm the admin sees the reminder; add a renewal contract for the next term and confirm the reminder disappears; confirm owners do not see the reminder.

**Acceptance Scenarios**:

1. **Given** a generator AMC ending on 20 January 2027 and today is 27 December 2026 (24 days left), **When** the block admin opens the block's home screen, **Then** they see "Generator AMC with <vendor> ends on 20 Jan 2027 – 24 days left".
2. **Given** a lift AMC ending in 45 days, **When** the admin opens the home screen, **Then** no reminder is shown for it.
3. **Given** a reminder is showing, **When** the admin records a new lift AMC that starts after the current one, **Then** the reminder for the old contract no longer shows.
4. **Given** an owner of the same block, **When** they open their home screen, **Then** no AMC reminder is shown to them.

---

### Edge Cases

- An expense or AMC payment date falls in a closed month: adding, editing, deleting, marking paid or unpaid is refused; corrections are made as adjustment entries in an open month.
- An AMC starting 1 January 2027 is paid on 20 December 2026: the amount counts in December 2026's spending, not January's.
- A lift AMC ended 31 Dec 2026 and is paid late on 15 Feb 2027: the term is pre-filled as 15 Feb 2027 – 14 Feb 2028, and the payment counts in February 2027.
- The admin paid the vendor but forgot to record it: they later mark it paid with the real (back-dated) payment date and fix the contract dates; all edits are logged.
- The super admin tries to edit AMC dates without active support access: refused.
- An AMC that was paid in a now-closed month cannot be unmarked or edited.
- An AMC's amount, vendor or dates are edited after it is paid: allowed only while the payment month is open, and the month's spending reflects the new amount.
- Two contracts of the same type overlap (e.g., a renewal recorded early): allowed; the reminder considers only the contract that ends last.
- A contract already ended without renewal: it is shown as "Ended" in the contract list; no further reminder is shown.
- Receipt photo upload fails or the connection drops: the expense is not saved half-way; the admin is told and can retry or save without the photo.
- A very large photo is chosen: it is reduced in size before upload so storage limits are respected.
- An expense in category "Other" has no note: the admin is asked to add a short note describing it.
- A user who is admin of Block A tries to read or change Block B's expenses or contracts: refused.
- The super admin tries to read expenses or contracts without active support access: refused.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every expense and every contract MUST belong to exactly one apartment and block; users MUST only see expenses and contracts of blocks they belong to.
- **FR-002**: Only the block's admin (or that apartment's admin) MUST be able to add, edit, delete, mark paid or mark unpaid; the only exception is AMC date corrections by the super admin under FR-007b; owners MUST be read-only. This MUST be enforced by the system's data layer, not only by screens.
- **FR-003**: The admin MUST be able to add an expense with: category (one of Common electricity, Watchman salary, Mops, Phenyl, Repairs, Other), amount in rupees (greater than zero, up to paise precision), date (within the selected month), optional note (required when category is Other, up to 500 characters) and an optional receipt photo.
- **FR-004**: The admin MUST be able to edit or delete an expense while its month is open.
- **FR-005**: The system MUST show, for a selected month, a date-wise list of expenses and totals per category and overall, including paid AMCs.
- **FR-006**: The admin MUST be able to add an AMC with: type (Lift or Generator), vendor (required), start date, end date (after start date), amount (greater than zero) and an optional note.
- **FR-007**: The admin MUST be able to mark an AMC as paid in full by entering the payment date, which is stored separately from the contract's start date and may fall before, on or after it; the full contract amount then counts as an expense of the month containing the payment date (never the start date), under the category "Lift AMC" or "Generator AMC".
- **FR-007a**: When the admin marks an AMC paid with a payment date after the contract's end date, the system MUST pre-fill a new term starting on the payment date and ending one year later minus one day (e.g., paid 15 Feb 2027 → 15 Feb 2027 to 14 Feb 2028); the admin MAY change these dates before saving. The payment date may be entered after the fact (back-dated) as long as its month is open.
- **FR-007b**: The block admin, the apartment admin, and the super admin MUST be able to edit an AMC's start date, end date and payment date. The super admin MUST be allowed only while an active support-access grant exists for that apartment. Changing only start or end dates does not change any month's spending and is allowed even when the payment month is closed; changing the payment date or amount follows the closed-month rule (FR-009, FR-010).
- **FR-008**: A paid AMC MUST be counted exactly once in spending: it MUST NOT also be entered as a separate expense by the system.
- **FR-009**: The admin MUST be able to mark a paid AMC as unpaid, or edit it, only while its payment month is open.
- **FR-010**: No expense or AMC payment MAY be added, changed or removed in a closed month, by any role.
- **FR-011**: Every add, edit, delete, mark-paid and mark-unpaid action MUST be logged with who did it, when, and the old and new values.
- **FR-012**: The system MUST show the block admin a reminder for each AMC whose end date is within the next 30 days (inclusive) and that has no later contract of the same type recorded, showing type, vendor, end date and days left.
- **FR-013**: AMC reminders MUST be shown only to the block's admins, not to owners.
- **FR-014**: The contract list MUST show each contract's status: Upcoming, Active, Ending soon (within 30 days), or Ended, plus Paid or Unpaid.
- **FR-015**: Receipt photos MUST be reduced in size before storage and MUST be readable only by members of the same block.
- **FR-016**: All money totals MUST be calculated on the server from stored amounts; screens only display them.

### Key Entities

- **Expense**: one payment made by the block. Belongs to an apartment and block. Has category, amount, date, optional note, optional receipt photo, who created it and when.
- **Expense category**: fixed list: Common electricity, Watchman salary, Mops, Phenyl, Repairs, Other. Lift AMC and Generator AMC appear as categories in spending summaries but are sourced from AMC payments only.
- **Maintenance contract (AMC)**: a yearly contract for the block's lift or generator. Belongs to an apartment and block. Has type, vendor, start date, end date, amount, optional note, paid status and payment date.
- **Month spending summary**: derived view of a block's month: list of expenses and paid AMCs, totals per category and the overall total.
- **AMC reminder**: derived from contracts; exists while a contract is within 30 days of its end and no later contract of the same type exists.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A block admin can record a new expense, including a receipt photo, in under 1 minute and in no more than three steps.
- **SC-002**: A block admin can record an AMC and later mark it paid, each in under 1 minute.
- **SC-003**: 100% of paid AMCs appear exactly once in the spending of the month they were paid; unpaid AMCs never appear.
- **SC-004**: Month totals per category always equal the sum of the listed items for that month, to the paisa.
- **SC-005**: Every contract ending within 30 days without a later contract triggers a visible reminder to the block admin; none is shown to owners.
- **SC-006**: 100% of attempts by owners, by admins of other blocks or apartments, or by the super admin without support access, to read or change these records are refused.
- **SC-007**: 100% of changes to expenses and contracts can be traced to the person who made them, with old and new values.

## Assumptions

- AMCs are paid in full in one payment (as stated in the project requirements); part-payments are out of scope.
- The month an AMC counts toward is the month of its payment date, not its start date.
- Only Lift and Generator contract types are needed now; other contract types use regular expenses.
- Renewals are recorded as new contracts; old contracts are kept for history.
- Reminders in this feature are shown inside the app (admin home screen and contract list). Push notifications for AMC due dates are delivered by the later notifications feature.
- One receipt photo per expense is enough.
- Closing months belongs to a later feature; until then every month is open, but this feature must respect the closed-month rule once it exists.
- Owners will see expenses and AMC status through the later owner-view feature; this feature only guarantees they can read and cannot change.
- Blocks share no costs; an expense belongs to exactly one block.

# Feature Specification: Tanker Deliveries

**Feature Branch**: `003-tanker-deliveries`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Everything in this feature belongs to the selected block, and only that block's admin can change it. The admin records each tanker delivery on the date it arrives, with date, number of tankers, rate per tanker, capacity in KL, vendor and an optional note. Rate and capacity are pre-filled from the block's defaults or the last entry, and the admin can change them for each entry, for example when a cheaper tanker is bought from another vendor or a smaller tanker is used. The date must fall within the selected month. The admin can add, edit or delete entries until the month is closed, and every change is logged with the old and new values. The app shows a date-wise list and a running month summary: total tankers, total cost, total KL delivered, average rate per tanker calculated as total cost divided by total tankers, and cost per KL calculated as total cost divided by total KL. For example, 15 tankers at 1400 rupees and 8 tankers at 1200 rupees, all 10 KL, give 23 tankers, 30600 rupees, 230 KL, an average of about 1330 rupees per tanker and about 133.04 rupees per KL. The app must not calculate the average by averaging the rates."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Record a tanker delivery (Priority: P1)

The block admin records a delivery on the day it arrives: date, number of tankers, rate per tanker, capacity in KL, vendor and an optional note. Rate and capacity are already filled in, so a typical entry needs only the number of tankers.

**Why this priority**: Without delivery records there is nothing to total or bill.

**Independent Test**: Add one delivery with only the number of tankers and vendor changed, and confirm it appears in the month's list with the pre-filled rate and capacity.

**Acceptance Scenarios**:

1. **Given** a block with a default rate and capacity and no entries yet, **When** the admin opens the add form, **Then** rate and capacity show the block's defaults.
2. **Given** a previous entry in the block, **When** the admin opens the add form, **Then** rate and capacity show that last entry's values.
3. **Given** a pre-filled form, **When** the admin changes the rate or capacity (for example a cheaper vendor or a smaller tanker) and saves, **Then** the entry keeps the changed values and the defaults are not altered.
4. **Given** the selected month is June, **When** the admin enters a date in July, **Then** the entry is rejected with a clear message.
5. **Given** a missing vendor, zero or negative tankers, a negative rate or a zero capacity, **When** the admin saves, **Then** the entry is rejected with a clear message.
6. **Given** two deliveries on the same date, **When** both are saved, **Then** both are kept as separate entries.

---

### User Story 2 - See the date-wise list and running month summary (Priority: P1)

The app shows the month's deliveries in date order and a running summary of total tankers, total cost, total KL delivered, average rate per tanker and cost per KL.

**Why this priority**: The summary is the reason for recording deliveries and feeds later billing.

**Independent Test**: Enter 15 tankers at 1400 rupees and 8 tankers at 1200 rupees, both 10 KL, and confirm the summary reads 23 tankers, 30,600 rupees, 230 KL, about 1,330 rupees per tanker and about 133.04 rupees per KL.

**Acceptance Scenarios**:

1. **Given** the example entries, **When** the admin or any block member opens the month, **Then** the summary shows 23 tankers, 30,600 rupees, 230 KL, an average of about 1,330 rupees per tanker and about 133.04 rupees per KL.
2. **Given** a month with no entries, **When** it is opened, **Then** all totals show zero and the averages show a dash, not an error.
3. **Given** entries at different rates, **When** the average is shown, **Then** it equals total cost divided by total tankers, never the average of the rates.
4. **Given** an entry is added, edited or deleted, **When** the admin returns to the month, **Then** the list and summary are up to date.
5. **Given** entries on several dates, **When** the list is shown, **Then** it is ordered by date.

---

### User Story 3 - Correct or remove an entry until the month closes (Priority: P2)

The admin edits or deletes an entry while the month is open. Once the month is closed, nobody can change it.

**Why this priority**: Mistakes happen; closed months must stay trustworthy.

**Independent Test**: Edit and delete entries in an open month, then mark the month closed and confirm every change is refused.

**Acceptance Scenarios**:

1. **Given** an open month, **When** the admin edits an entry's tankers, rate, capacity, vendor, date or note, **Then** the change is saved and the summary updates.
2. **Given** an open month, **When** the admin deletes an entry, **Then** it disappears from the list and summary.
3. **Given** a closed month, **When** anyone tries to add, edit or delete an entry, **Then** the change is refused with a message that the month is closed.
4. **Given** an edit that moves the date outside the selected month, **When** saved, **Then** it is rejected.

---

### User Story 4 - Change history (Priority: P2)

Every add, edit and delete is logged with who made it, when, and the old and new values.

**Why this priority**: Money records need accountability.

**Independent Test**: Add, edit and delete an entry, then view the history and confirm three records with correct old and new values.

**Acceptance Scenarios**:

1. **Given** an edited entry, **When** the admin views its history, **Then** it shows who changed it, when, and the old and new values.
2. **Given** a deleted entry, **When** the admin views the block history, **Then** the deletion is shown with the values it had.
3. **Given** the history, **When** anyone tries to change or remove a history record, **Then** it is refused.

---

### User Story 5 - Block-only access (Priority: P3)

Deliveries belong to one block. Only that block's admin can add, edit or delete them. Members of the block can read the list and summary. Nobody outside the block can see or change them.

**Why this priority**: Isolation is mandatory but builds on the roles from earlier features.

**Independent Test**: Try each action as the block admin, an owner of the block, another block's admin, another apartment's admin and the super admin.

**Acceptance Scenarios**:

1. **Given** the block admin of block A, **When** they add, edit or delete entries in A, **Then** it succeeds in an open month.
2. **Given** an owner of block A, **When** they open deliveries, **Then** they can read the list and summary but cannot change anything.
3. **Given** the admin of block B in the same apartment, **When** they try to read or change block A's deliveries, **Then** it is refused.
4. **Given** an admin of a different apartment, **When** they try to read or change them, **Then** it is refused.
5. **Given** the super admin without an active support grant, **When** they try to read deliveries, **Then** it is refused; with an active grant they can read only.
6. **Given** a user with several blocks, **When** they switch block, **Then** only the selected block's deliveries are shown.

---

### Edge Cases

- Rates are entered in rupees with up to 2 decimals and stored exactly, so totals have no rounding drift.
- Capacity may be fractional (for example 7.5 KL) up to 3 decimals, stored exactly in litres.
- Cost per KL and average rate are rounded only once, at display, from exact totals.
- A month with entries of capacity 0 cannot exist because capacity must be above zero; total KL of zero shows a dash.
- Deleting every entry returns the month to the empty state.
- Two admins editing the same entry: the later save wins and both changes appear in the history.
- Changing the block's default rate or capacity later does not change existing entries.
- Selecting a past month that is still open allows entries dated within that month.
- Suspended apartment: deliveries cannot be read or changed.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every delivery MUST belong to exactly one block and apartment and MUST be visible only to members of that block (and its apartment admin).
- **FR-002**: Only the block admin of the block, or the apartment admin of its apartment, MUST be able to add, edit or delete deliveries; owners MUST be read-only.
- **FR-003**: A delivery MUST record date, number of tankers, rate per tanker, capacity in KL, vendor and an optional note.
- **FR-004**: The date MUST fall within the selected month; otherwise the entry MUST be rejected.
- **FR-005**: Number of tankers MUST be a whole number of at least 1; rate MUST be zero or more; capacity MUST be more than zero; vendor MUST NOT be blank.
- **FR-006**: The add form MUST pre-fill rate and capacity from the block's most recent entry, or from the block's defaults when none exists, and the admin MUST be able to change both per entry.
- **FR-007**: Changing a delivery's rate or capacity MUST NOT change the block's defaults or any other entry.
- **FR-008**: Several deliveries on the same date MUST be allowed.
- **FR-009**: Rates MUST be stored as exact whole paise and capacity as exact whole litres, so no precision is lost.
- **FR-010**: Admins MUST be able to edit and delete deliveries only while the month is open; changes to a closed month MUST be refused.
- **FR-011**: The app MUST show the month's deliveries in date order.
- **FR-012**: The app MUST show a month summary of total tankers, total cost, total KL delivered, average rate per tanker and cost per KL.
- **FR-013**: Total cost MUST equal the sum of tankers times rate for each entry; total KL MUST equal the sum of tankers times capacity.
- **FR-014**: Average rate per tanker MUST equal total cost divided by total tankers, and cost per KL MUST equal total cost divided by total KL; they MUST NOT be computed by averaging individual rates or per-entry values.
- **FR-015**: Rounding MUST happen only once, on the final displayed average and cost per KL; totals MUST be exact.
- **FR-016**: When there are no entries or total KL is zero, averages MUST show as not available rather than an error.
- **FR-017**: Every add, edit and delete MUST be recorded with who, when, and the old and new values, and history records MUST NOT be editable or deletable.
- **FR-018**: The summary MUST be calculated by the database, not by the app, from the stored entries.
- **FR-019**: Block members MUST be able to read the list and summary; users outside the block MUST NOT.

### Key Entities

- **Tanker Delivery**: One delivery record for a block: date, number of tankers, rate per tanker, capacity per tanker, vendor, optional note, and who recorded it.
- **Month Summary**: Calculated view of a block's month: total tankers, total cost, total KL, average rate per tanker, cost per KL.
- **Delivery History Entry**: Log of an add, edit or delete with actor, time, and old and new values.
- **Block Defaults**: Existing default tanker rate and capacity used only to pre-fill the form.
- **Billing Month**: A calendar month for a block that is either open or closed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin can record a typical delivery in under 30 seconds, entering only the number of tankers and vendor.
- **SC-002**: The example (15 at 1,400 rupees and 8 at 1,200 rupees, all 10 KL) yields exactly 23 tankers, 30,600 rupees, 230 KL, an average of 1,330.43 and a cost per KL of 133.04.
- **SC-003**: For 100% of tested combinations the average equals total cost divided by total tankers, never the mean of rates.
- **SC-004**: The summary updates within 2 seconds of saving a change.
- **SC-005**: 100% of changes to a closed month are refused.
- **SC-006**: 100% of adds, edits and deletes appear in the history with correct old and new values.
- **SC-007**: 0% of cross-block and cross-apartment read or write attempts succeed.
- **SC-008**: 95% of admins add their first delivery without help.

## Assumptions

- Builds on blocks, roles, default tanker rate and capacity, scope switching, audit history and support access from features 001 and 002.
- Closing a month is a later feature; until it exists every month is open, and this feature only respects the closed state when it is set.
- All amounts are in Indian rupees; one KL equals 1,000 litres.
- The vendor is free text, not a managed list.
- The summary shows the average rate to the nearest rupee on the main view and both averages to 2 decimals where space allows; exact figures are never rounded before the final step.
- Entries cannot be restored after deletion, except by re-entering; the history keeps the deleted values.
- Owners can read deliveries of their own block, consistent with the existing rule that block members read block data.

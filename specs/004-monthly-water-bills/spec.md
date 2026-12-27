# Feature Specification: Monthly Meter Readings and Water Bills

**Feature Branch**: `004-monthly-water-bills`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Everything in this feature belongs to the selected block, and only that block's admin can change it. Bills are generated at the start of each month for the previous month; for example, on 1 December the admin enters November's readings and generates November's bills. The admin sees one list of all flats with the previous reading filled in and types the current reading for each. Litres used is current minus previous. If the current reading is lower, the admin must choose whether the meter rolled over or was replaced. If it rolled over, litres used is 100000 minus previous plus current; for example, previous 92500 and current 07500 gives 15000 litres. If it was replaced, the admin enters the new starting reading and a note. Warn the admin if usage is more than double the flat's usual usage or close to zero, but allow saving after confirmation. The admin can attach a meter photo. The water rate uses all date-wise tanker entries for that month: cost per KL is total tanker cost divided by total KL delivered. A flat's water charge is litres used multiplied by total tanker cost divided by total litres delivered, rounded to the nearest rupee only at the end. For example, with all 23 tankers at 1400 rupees and 10 KL, a flat using 15000 litres pays 2100 rupees for water; with 15 tankers at 1400 and 8 at 1200, it pays 1996 rupees. Each bill is the fixed maintenance plus the water charge. If tanker entries change before the month is closed, the admin can regenerate the bills, and the app shows which bills changed."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enter the month's readings for all flats (Priority: P1)

The block admin opens the billing month (by default the previous month) and sees one list of all active flats with each flat's previous reading already filled in. The admin types the current reading for each flat and the app shows the litres used.

**Why this priority**: Readings are the input to every bill.

**Independent Test**: Open a month, type current readings for several flats, and confirm each shows the correct litres used.

**Acceptance Scenarios**:

1. **Given** it is 1 December and the block has active flats, **When** the admin opens billing, **Then** November is offered as the month and every active flat is listed with its previous reading filled in.
2. **Given** a flat with previous reading 01234 and current reading 02234, **When** the admin types the current reading, **Then** litres used shows 1,000.
3. **Given** a flat with no earlier reading, **When** the list opens, **Then** its previous reading is the meter's starting reading from the flat record.
4. **Given** an inactive flat, **When** the list opens, **Then** it is not listed.
5. **Given** a reading with more digits than the flat's meter shows, or a negative or non-numeric value, **When** the admin types it, **Then** it is rejected with a clear message.
6. **Given** some flats have no current reading yet, **When** the admin saves, **Then** the readings entered are kept and the missing flats stay marked "not entered".

---

### User Story 2 - Handle rollover and meter replacement (Priority: P1)

When a current reading is lower than the previous one, the admin must say whether the meter rolled over or was replaced before the reading can be saved.

**Why this priority**: Without this, a lower reading would produce wrong or negative usage.

**Independent Test**: Enter a lower current reading and complete each choice; check the litres used for each.

**Acceptance Scenarios**:

1. **Given** previous 92500 and current 07500 on a 5-digit meter, **When** the admin chooses "rolled over", **Then** litres used is 100000 − 92500 + 7500 = 15,000.
2. **Given** a lower current reading, **When** the admin has not chosen rolled over or replaced, **Then** the reading cannot be saved.
3. **Given** the admin chooses "replaced", **When** they enter the new starting reading and a note, **Then** the reading is saved, litres used is current minus the new starting reading, and the new starting reading and note are kept with the reading.
4. **Given** "replaced" is chosen, **When** the new starting reading or the note is missing, **Then** the reading cannot be saved.
5. **Given** a replaced meter, **When** the next month opens, **Then** that flat's previous reading is this month's current reading.
6. **Given** a 6-digit meter, **When** the admin chooses rolled over, **Then** the rollover uses 1,000,000 as the limit for that meter.

---

### User Story 3 - Usage warnings with confirmation (Priority: P2)

The app warns when a flat's usage is more than double its usual usage or close to zero. The admin can still save after confirming.

**Why this priority**: Catches typing mistakes and leaks, but readings can be entered without it.

**Independent Test**: Enter an unusually high reading and an unusually low one, see the warnings, confirm, and save.

**Acceptance Scenarios**:

1. **Given** a flat whose usual usage is 10,000 litres, **When** the admin enters a reading giving 25,000 litres, **Then** the app warns that usage is more than double the usual and asks for confirmation before saving.
2. **Given** a flat whose reading gives close to zero litres, **When** the admin enters it, **Then** the app warns and asks for confirmation.
3. **Given** a warning, **When** the admin confirms, **Then** the reading is saved and marked as confirmed.
4. **Given** a warning, **When** the admin declines, **Then** the reading is not saved and can be corrected.
5. **Given** a flat with no earlier usage to compare, **When** a reading is entered, **Then** only the close-to-zero warning can appear.

---

### User Story 4 - Attach a meter photo (Priority: P3)

The admin can attach a photo of the meter to a flat's reading.

**Why this priority**: Useful evidence, but not needed for billing.

**Independent Test**: Attach a photo to a reading and open it again.

**Acceptance Scenarios**:

1. **Given** a reading, **When** the admin attaches a photo, **Then** the photo is saved with that reading and can be viewed later.
2. **Given** a very large photo, **When** it is attached, **Then** it is reduced in size before saving so it stays small.
3. **Given** a reading with a photo, **When** the admin replaces or removes it, **Then** the change is saved.
4. **Given** someone outside the block, **When** they try to open the photo, **Then** it is refused.

---

### User Story 5 - Generate bills from tanker costs (Priority: P1)

After readings are entered, the admin generates the month's bills. Each flat's water charge uses the month's total tanker cost divided by total litres delivered, rounded to the nearest rupee only at the end. Each bill is the fixed maintenance plus the water charge.

**Why this priority**: This is the purpose of the feature.

**Independent Test**: With the 23-tanker example, generate bills and check a flat using 15,000 litres is charged 2,100 rupees for water.

**Acceptance Scenarios**:

1. **Given** 23 tankers at 1,400 rupees of 10 KL each (total cost 32,200 rupees, 230,000 litres), **When** bills are generated, **Then** a flat that used 15,000 litres has a water charge of 2,100 rupees.
2. **Given** 15 tankers at 1,400 rupees and 8 tankers at 1,200 rupees, all 10 KL (total cost 30,600 rupees, 230,000 litres), **When** bills are generated, **Then** a flat that used 15,000 litres has a water charge of 1,996 rupees (1,995.65 rounded at the end).
3. **Given** fixed maintenance of 1,000 rupees and a water charge of 2,100 rupees, **When** the bill is generated, **Then** the bill total is 3,100 rupees.
4. **Given** the month has no tanker entries, **When** the admin tries to generate bills, **Then** generation is refused with a message that tanker entries are needed first.
5. **Given** some active flats have no current reading, **When** the admin tries to generate bills, **Then** generation is refused and the flats missing readings are listed.
6. **Given** the cost per KL is shown, **When** it is calculated, **Then** it equals total tanker cost divided by total KL delivered and is never an average of rates.
7. **Given** the bill list, **When** it is shown, **Then** each flat shows previous reading, current reading, litres used, water charge, fixed maintenance and total.

---

### User Story 6 - Regenerate bills and see what changed (Priority: P2)

If tanker entries change after bills are generated and the month is still open, the admin can regenerate the bills, and the app shows which bills changed.

**Why this priority**: Keeps bills correct when a tanker entry is corrected.

**Independent Test**: Generate bills, edit a tanker entry, regenerate, and see the changed bills with old and new totals.

**Acceptance Scenarios**:

1. **Given** generated bills and an edited tanker entry in an open month, **When** the admin regenerates, **Then** all bills are recalculated from the current tanker entries and readings.
2. **Given** regeneration, **When** it finishes, **Then** the app lists each bill whose water charge or total changed, with old and new amounts, and says how many were unchanged.
3. **Given** nothing changed, **When** the admin regenerates, **Then** the app reports that no bills changed.
4. **Given** a closed month, **When** the admin tries to regenerate or edit readings, **Then** it is refused.
5. **Given** a regeneration, **When** the history is viewed, **Then** it records who regenerated and when, with the old and new values of each changed bill.

---

### User Story 7 - Block-only access (Priority: P3)

Everything belongs to one block. Only that block's admin can enter readings, attach photos and generate or regenerate bills. Members of the block can read their own bill; admins can read all bills.

**Why this priority**: Isolation is mandatory but builds on the roles from earlier features.

**Independent Test**: Try each action as the block admin, an owner, another block's admin and another apartment's admin.

**Acceptance Scenarios**:

1. **Given** the block admin, **When** they enter readings and generate bills, **Then** it succeeds in an open month.
2. **Given** an owner of a flat, **When** they open billing, **Then** they can read their own flat's bill and reading but cannot change anything.
3. **Given** an owner, **When** they try to read another flat's bill or reading, **Then** it is refused.
4. **Given** the admin of a different block or apartment, **When** they try to read or change this block's readings or bills, **Then** it is refused.
5. **Given** the super admin without a support grant, **When** they try to read readings or bills, **Then** it is refused.

---

### Edge Cases

- Current reading equal to previous: litres used is 0, which triggers the close-to-zero warning.
- Replaced meter: the new starting reading must be within the meter's digit range; litres used cannot be negative.
- Rollover litres cannot exceed what the meter could show; a rollover result that is implausibly large still triggers the double-usage warning.
- A flat added mid-year has no earlier reading; its starting reading is its previous reading.
- A flat deactivated before the month is billed is not listed or billed.
- Readings saved but bills not yet generated can be edited freely until the month is closed.
- Editing a reading after bills are generated marks the bills out of date until the admin regenerates.
- Water charge rounding happens once per flat on the exact calculation, never on the rate.
- Block with a fixed maintenance override uses its own amount; the amount used is the one in force when the bill is generated.
- Total litres delivered of zero cannot occur with tanker entries present; with no entries, bills are refused.
- Suspended apartment: nothing in this feature can be read or changed.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every reading, photo and bill MUST belong to exactly one flat, block and apartment, and MUST be visible only to the block's admins and, for their own flat, its owner.
- **FR-002**: Only the block's admin (or the apartment admin) MUST be able to enter or change readings, attach photos, and generate or regenerate bills; owners MUST be read-only.
- **FR-003**: The app MUST offer the previous month as the default billing month and show one list of all active flats for it.
- **FR-004**: Each flat's previous reading MUST be filled in from the last saved current reading (or its replacement starting reading), or from the meter's starting reading when there is none.
- **FR-005**: Readings MUST be stored as whole litres exactly as typed and MUST fit the flat's meter digits.
- **FR-006**: Litres used MUST equal current reading minus previous reading when current is not lower than previous.
- **FR-007**: When current is lower than previous, the admin MUST choose "rolled over" or "replaced" before saving.
- **FR-008**: For a rollover, litres used MUST equal the meter's limit (10 to the power of its digit count, for example 100,000 for 5 digits) minus previous plus current.
- **FR-009**: For a replaced meter, the admin MUST enter the new starting reading and a note; litres used MUST equal current minus the new starting reading, and both MUST be kept with the reading.
- **FR-010**: The app MUST warn when litres used is more than double the flat's usual usage, or close to zero, and MUST require confirmation before saving; the confirmation MUST be recorded.
- **FR-011**: The admin MUST be able to attach, replace and remove a meter photo per reading; photos MUST be reduced in size before saving and MUST be readable only by those who can read the reading.
- **FR-012**: The month's water rate MUST come from all tanker entries dated within that month: cost per KL equals total tanker cost divided by total KL delivered.
- **FR-013**: A flat's water charge MUST equal litres used multiplied by total tanker cost divided by total litres delivered, rounded to the nearest rupee only at the end.
- **FR-014**: Each bill MUST equal the block's fixed maintenance plus the water charge, and MUST be stored in whole paise.
- **FR-015**: Bills MUST NOT be generated when the month has no tanker entries or when any active flat lacks a current reading; the missing items MUST be listed.
- **FR-016**: All bill and rate calculations MUST be done by the database, never by the app, using exact whole numbers and rounding once at the end.
- **FR-017**: While the month is open, the admin MUST be able to regenerate bills after tanker entries, readings or settings change, and the app MUST show which bills changed with their old and new amounts.
- **FR-018**: Readings and bills of a closed month MUST NOT be changeable by any role.
- **FR-019**: Every reading change, confirmation, photo change, bill generation and regeneration MUST be logged with who, when, and old and new values; logs MUST NOT be editable or deletable.
- **FR-020**: Inactive flats MUST NOT be listed or billed.

### Key Entities

- **Billing Month**: A calendar month for a block, open or closed, with its bills.
- **Meter Reading**: One flat's current reading for a month, with previous reading, how a lower reading was handled (none, rolled over, replaced), new starting reading and note when replaced, confirmation of any warning, and optional photo.
- **Meter Photo**: An image attached to a reading.
- **Bill**: One flat's bill for a month: litres used, water charge, fixed maintenance, total, and when it was generated.
- **Bill Change**: The old and new amounts of a bill after regeneration.
- **Month Rate**: The month's total tanker cost, total litres delivered and cost per KL, taken from the tanker deliveries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin can enter readings for a 30-flat block and generate bills in under 15 minutes.
- **SC-002**: With 23 tankers at 1,400 rupees of 10 KL, a flat using 15,000 litres is billed exactly 2,100 rupees for water; with 15 at 1,400 and 8 at 1,200 it is billed exactly 1,996 rupees.
- **SC-003**: For a 5-digit meter with previous 92500 and current 07500, litres used is exactly 15,000.
- **SC-004**: 100% of lower readings are blocked from saving until rollover or replacement is chosen.
- **SC-005**: 100% of readings with usage over double the usual, or close to zero, show a warning before saving.
- **SC-006**: After regeneration, 100% of bills whose amounts changed are listed with old and new amounts.
- **SC-007**: 100% of attempts to change a closed month are refused.
- **SC-008**: 0% of cross-block, cross-apartment and owner-write attempts succeed, and no owner can read another flat's bill or reading.
- **SC-009**: Photos are stored at a small size so a block's monthly photos fit comfortably within free storage limits.

## Assumptions

- Builds on features 001 to 003: flats, meters, block settings (fixed maintenance), tanker deliveries and the month summary, scope switching and audit history.
- "Usual usage" is the flat's average litres used over its previous three billed months; with no earlier usage, no double-usage warning appears. "Close to zero" means under 100 litres.
- The rollover limit is derived from each meter's digit count, so a 5-digit meter rolls over at 100,000.
- Closing a month is a later feature; until it exists every month is open, and this feature only respects the closed state when it is set.
- Bills are generated manually by the admin at the start of the next month; the app only suggests the previous month and does not generate bills automatically.
- Payments, balances, rollover of unpaid amounts, UPI links, PDF statements and reminders belong to later features.
- Photos are compressed on the device before upload, as agreed for the project, and stored in the free storage plan.
- Fixed maintenance used for a bill is the block's effective value at the time of generation.
- All amounts are in Indian rupees, stored as whole paise; one KL equals 1,000 litres.

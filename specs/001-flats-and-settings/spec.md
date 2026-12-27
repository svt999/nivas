# Feature Specification: Flats and Settings

**Feature Branch**: `001-flats-and-settings`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Everything in this feature belongs to the selected apartment and block. The block admin adds flats with flat number, owner name, email and mobile number, and invites the owner to the app. The apartment admin sets default settings: fixed monthly maintenance (default 1000 rupees), default tanker capacity in KL (default 10), default tanker rate, meter digits (default 5) and billing day (default 1st of the month). A block can override these settings. Each flat's meter has its own digit count and starting reading."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Block admin adds flats and owners (Priority: P1)

A block admin opens the selected block and adds each flat one by one: flat number, owner name, owner email and owner mobile number, plus the flat's water meter details (digit count and starting reading). The digit count is pre-filled from the block's effective setting so most flats need no change. The admin sees the list of all flats in the block and can edit a flat's details or deactivate a flat that should no longer be billed.

**Why this priority**: Every later feature (readings, bills, payments, owner view) depends on flats existing with a correct starting meter reading. Without flats nothing else can work.

**Independent Test**: Sign in as a block admin, add several flats with owner and meter details, and confirm the flat list shows them correctly; confirm another block's admin and the block's owners cannot add or change them.

**Acceptance Scenarios**:

1. **Given** a block admin viewing an empty block, **When** they add flat "A-101" with owner name, email, mobile, meter digits 5 and starting reading 01234, **Then** the flat appears in the block's flat list with those details.
2. **Given** a block that already has flat "A-101", **When** the admin tries to add another flat numbered "A-101" in the same block, **Then** saving is blocked with a message that the flat number already exists in this block.
3. **Given** a flat with meter digits 5, **When** the admin enters a starting reading of 123456, **Then** saving is blocked with a message that the reading cannot exceed 99999 for a 5-digit meter.
4. **Given** a block admin of Block A, **When** they try to view or change flats of Block B or of another apartment, **Then** access is refused.
5. **Given** an owner, **When** they try to add, edit or deactivate any flat, **Then** the change is refused.
6. **Given** a flat with an existing owner, **When** the admin edits the owner name or mobile number, **Then** the change is saved and recorded in the audit trail with the old and new values, who made it and when.

---

### User Story 2 - Invite owners to the app (Priority: P1)

After adding a flat, the block admin invites the owner. The owner receives an invitation at their email address; when they sign in with that email they are automatically linked to their flat in that block as an owner and can see that block's data (read-only). The admin can see each flat's invitation status (not invited, invited, joined) and can resend an invitation.

**Why this priority**: Owners must be able to reach the app to see bills and pay; it is the bridge between admin data entry and owner value.

**Independent Test**: Add a flat with an owner email, send the invitation, sign in as that email, and confirm the user lands in the right block as an owner of that flat with no edit rights.

**Acceptance Scenarios**:

1. **Given** a flat with an owner email and status "not invited", **When** the admin taps Invite, **Then** an invitation is sent to that email and the status becomes "invited".
2. **Given** an invited owner, **When** they sign in with the invited email, **Then** they become an owner of that flat in that block and the status becomes "joined".
3. **Given** an owner who already uses the app for a flat in another block or apartment, **When** they are invited to a new flat, **Then** the new flat is added to their memberships and they can switch between them.
4. **Given** a flat with no owner email, **When** the admin views the flat, **Then** the Invite action is unavailable and the admin is told an email is needed to invite.
5. **Given** an invited owner who has not joined, **When** the admin changes the flat's owner email, **Then** the old invitation stops working and a new invitation can be sent to the new email.
6. **Given** an owner in the block, **When** they view the block's flat list, **Then** they never see other owners' email addresses or mobile numbers.
7. **Given** a flat whose owner has joined, **When** the admin changes the owner's mobile number (or email) and confirms the warning, **Then** the current owner loses access to that flat immediately and the flat's status becomes "not invited".
8. **Given** a flat whose owner has joined, **When** the admin changes only the owner name, **Then** the owner keeps access.

---

### User Story 3 - Apartment admin sets apartment-wide default settings (Priority: P2)

The apartment admin sets the default settings that every block in the apartment uses unless a block overrides them: fixed monthly maintenance (default ₹1,000), default tanker capacity in KL (default 10), default tanker rate in rupees, meter digits (default 5) and billing day (default 1st of the month). A new apartment starts with these defaults already in place, except the tanker rate, which the admin enters.

**Why this priority**: Bills and tanker entries depend on these values, but sensible defaults let flats be added (P1) before settings are reviewed.

**Independent Test**: As apartment admin, view the settings with their default values, change them, and confirm every block without an override shows the new effective values.

**Acceptance Scenarios**:

1. **Given** a newly created apartment, **When** the apartment admin opens settings, **Then** they see fixed maintenance ₹1,000, tanker capacity 10 KL, meter digits 5, billing day 1 and an empty tanker rate to be filled in.
2. **Given** the apartment settings, **When** the admin changes fixed maintenance to ₹1,200, **Then** every block without its own fixed-maintenance override shows ₹1,200 as its effective value.
3. **Given** the settings form, **When** the admin enters an invalid value (negative amount, capacity of 0, billing day 31, meter digits 12), **Then** saving is blocked with a clear message giving the allowed range.
4. **Given** a block admin or owner, **When** they try to change apartment-wide default settings, **Then** the change is refused.
5. **Given** any settings change, **When** it is saved, **Then** it is recorded in the audit trail with old and new values, who made it and when.

---

### User Story 4 - Block overrides apartment defaults (Priority: P2)

A block whose situation differs (for example a different fixed maintenance or a different tanker vendor rate) can override any of the apartment default settings individually. Each setting shows whether it is inherited from the apartment or overridden for this block, and an override can be removed so the block returns to the apartment value.

**Why this priority**: Blocks are managed separately; multi-block apartments need different values, but single-block apartments can work with defaults alone.

**Independent Test**: Override one setting on Block A, confirm Block A shows the overridden value while Block B still shows the apartment value, then remove the override and confirm Block A returns to the apartment value.

**Acceptance Scenarios**:

1. **Given** apartment fixed maintenance ₹1,000, **When** Block A's fixed maintenance is overridden to ₹1,500, **Then** Block A's effective value is ₹1,500, marked "overridden", and Block B's stays ₹1,000, marked "from apartment".
2. **Given** Block A overrides fixed maintenance, **When** the apartment admin later changes the apartment value to ₹1,100, **Then** Block A still uses ₹1,500 and Block B uses ₹1,100.
3. **Given** Block A overrides fixed maintenance, **When** the override is removed, **Then** Block A's effective value returns to the current apartment value.
4. **Given** an admin of Block A, **When** they try to change Block B's settings, **Then** the change is refused.
5. **Given** an owner, **When** they view block settings, **Then** they can see the effective fixed maintenance and billing day but cannot change anything.

---

### User Story 5 - Per-flat meter settings (Priority: P3)

Each flat's water meter has its own digit count and starting reading, because flats may have different meter models. The digit count is pre-filled from the block's effective meter-digits setting and can be changed per flat. The starting reading is the reading from which the first month's usage will be calculated.

**Why this priority**: Most flats use the default meter; per-flat differences are needed for correctness but affect a minority of flats.

**Independent Test**: Add one flat with a 6-digit meter and another with the default 5 digits, and confirm each flat's stored digit count and starting reading, and that the maximum allowed reading differs accordingly.

**Acceptance Scenarios**:

1. **Given** a block with effective meter digits 5, **When** the admin adds a flat, **Then** the meter digit count is pre-filled as 5.
2. **Given** a flat meter set to 6 digits, **When** the admin enters a starting reading of 123456, **Then** it is accepted (maximum 999999).
3. **Given** a starting reading entered as "01234", **When** saved, **Then** the reading is stored exactly as the litre value 1234 and displayed padded to the meter's digit count ("01234").
4. **Given** a flat that already has a monthly reading recorded, **When** the admin tries to change its meter digit count or starting reading directly, **Then** the change is refused and the admin is told to record a meter replacement instead.
5. **Given** the block's meter-digits setting changes from 5 to 6, **When** the admin views existing flats, **Then** existing flats keep their own digit counts; only flats added afterwards are pre-filled with 6.

---

### User Story 6 - Block admin handover (Priority: P2)

Block admins are usually flat owners who volunteer for a while. When the role passes to someone else, the apartment admin or the current block admin picks a joined owner of the block and makes them block admin. The old block admin goes back to being an ordinary owner of their flat, and the chosen owner becomes the block admin. If the block admin's own flat changes hands (its owner email or mobile is changed), the old person loses both the owner and the admin role for that block, and the new owner of that flat becomes block admin automatically when they join.

**Why this priority**: Volunteer admins change regularly; without handover, the block would be stuck with an admin who has stepped down or moved out. It needs owners to have joined (US2), so it follows the P1 stories.

**Independent Test**: With Ravi as block admin (owner of A-101) and Priya the joined owner of A-102, make Priya block admin and confirm Ravi can now only view. Then change A-102's owner mobile and confirm Priya loses access, and that A-102's next owner becomes block admin when they join.

**Acceptance Scenarios**:

1. **Given** Ravi is block admin and owner of A-101 and Priya is the joined owner of A-102, **When** the apartment admin makes Priya block admin, **Then** Priya becomes block admin and Ravi stays an owner of A-101 with view-only access.
2. **Given** the same block, **When** Ravi himself hands the role to Priya, **Then** the result is the same as scenario 1.
3. **Given** a flat whose owner has not joined, or a person outside the block, **When** an admin tries to make them block admin, **Then** the handover is refused with a message that only joined owners of this block can be chosen.
4. **Given** a block with a block admin, **When** the role is handed over, **Then** the block still has exactly one block admin.
5. **Given** Ravi is block admin and owner of A-101, **When** A-101's owner email or mobile is changed and the admin confirms a warning that names Ravi as block admin, **Then** Ravi immediately loses both the owner access for A-101 and the block admin role, and the block has no block admin until A-101's new owner joins.
6. **Given** scenario 5, **When** A-101's new owner signs in with the invited email, **Then** they become owner of A-101 and block admin.
7. **Given** scenario 5, **When** the apartment admin makes someone else block admin before A-101's new owner joins, **Then** A-101's new owner joins as an ordinary owner.
8. **Given** Ravi also owns A-105 in the same block, **When** A-101 is sold (scenario 5), **Then** Ravi remains an owner of A-105 with view-only access.
9. **Given** an owner, **When** they try to hand over or take the block admin role, **Then** the action is refused; every handover is recorded in the audit trail.

---

### Edge Cases

- **Duplicate flat numbers**: Flat numbers must be unique within a block (case- and space-insensitive, so "a-101" and "A-101 " are the same); the same flat number may exist in different blocks.
- **Same owner, several flats**: One person may own several flats in the same or different blocks; they get one account and see each flat they own.
- **Same email entered for two flats in different apartments**: Allowed; memberships are per flat.
- **Flat sold / owner changes**: The admin changes the owner's email or mobile number (and usually the name); the previous owner's access to that flat ends immediately, while the flat's history (readings, bills, payments) stays with the flat. Changing only the name (e.g. fixing a spelling) keeps the current owner's access.
- **Deactivating a flat**: A flat with any history cannot be deleted, only deactivated; deactivated flats are excluded from future bills but remain in past records. A flat with no history may be deleted.
- **Invitation sent to the wrong email**: The admin can correct the email; the earlier invitation is cancelled.
- **Settings changed mid-month**: Changes apply to bills generated after the change; closed months are never affected.
- **Billing day 29–31**: Not allowed, so the billing day exists in every month.
- **Default tanker rate not set**: Flats and other settings can be saved; the missing rate is flagged as "not set" and simply pre-fills nothing until entered.
- **Mobile number formats**: "+91 98765 43210", "09876543210" and "9876543210" are all recognised as the same Indian mobile number and stored in one consistent form.
- **Block admin's flat sold**: The admin role leaves with the person; the block has no block admin until the flat's new owner joins or someone else is appointed, and the apartment admin can manage the block meanwhile.
- **Block admin with no flat**: If the outgoing block admin owns no flat in the block, a handover removes their access to the block entirely.
- **Apartment admin who also acts as block admin**: The apartment admin role is never changed by a handover or an owner replacement.
- **Free plan limit**: If the apartment is on the free plan and already has 30 flats, adding a 31st is refused with an explanation of what the paid plan adds.

## Requirements *(mandatory)*

### Functional Requirements

**Scope and access**

- **FR-001**: All flats and settings MUST belong to exactly one apartment, and flats and block settings MUST belong to exactly one block within that apartment; every screen in this feature works on the user's currently selected apartment and block.
- **FR-002**: The system MUST prevent any user from reading or changing flats or settings of an apartment or block they do not belong to, enforced at the data layer, not only in screens.
- **FR-003**: Only the block admin of a block and the apartment admin of its apartment MUST be able to add, edit, deactivate or delete flats in that block. Owners MUST only view.
- **FR-004**: Owner email addresses and mobile numbers MUST be visible only to admins of that block or apartment; other owners MUST NEVER be able to read them.

**Flats**

- **FR-005**: Admins MUST be able to add a flat with: flat number (required), owner name (required), owner email (optional), owner mobile number (optional), meter digit count (required, pre-filled) and starting meter reading (required).
- **FR-006**: The system MUST reject a flat number that already exists in the same block, comparing without regard to letter case or surrounding spaces.
- **FR-007**: The system MUST validate owner email format and Indian mobile numbers (10 digits starting with 6, 7, 8 or 9, optionally prefixed with +91 or 0) and store mobile numbers in one consistent format.
- **FR-008**: Admins MUST be able to edit flat number, owner name, owner email and owner mobile number at any time.
- **FR-009**: Admins MUST be able to deactivate a flat; deactivated flats MUST be excluded from future billing but kept in history. A flat with no readings, bills or payments MAY be deleted; a flat with any history MUST NOT be deleted.
- **FR-010**: Admins MUST be able to see the block's flat list with flat number, owner name, invitation status and active/inactive status, sorted by flat number.
- **FR-011**: When the free-plan flat limit (30 flats per apartment) is reached, the system MUST refuse new flats and explain what the paid plan adds.

**Owner invitations**

- **FR-012**: Admins MUST be able to invite a flat's owner to the app using the flat's owner email; the action MUST be unavailable when the flat has no email.
- **FR-013**: When an invited person signs in with the invited email (by email link or Google sign-in using that email), the system MUST link them as an owner of that flat in that block.
- **FR-014**: Each flat MUST show an invitation status of "not invited", "invited" or "joined", and admins MUST be able to resend an invitation that has not yet been accepted.
- **FR-015**: Invitations MUST expire after 7 days if not accepted; an expired invitation can be resent.
- **FR-016**: Changing a flat's owner email or mobile number MUST be treated as an owner replacement: any pending invitation for the flat is cancelled and every current owner of the flat loses access immediately. A change means replacing an existing value with a different one or clearing it; adding an email or mobile where none existed is not a replacement. Editing only the owner name is a correction and MUST NOT change access. Before saving a replacement on a flat whose owner has joined, the admin MUST be warned that the current owner will lose access.
- **FR-017**: A person owning flats in several blocks or apartments MUST have one account with a membership per flat and be able to switch between them.

**Settings**

- **FR-018**: Each apartment MUST have default settings, pre-set on creation: fixed monthly maintenance ₹1,000; tanker capacity 10 KL; tanker rate not set; meter digits 5; billing day 1.
- **FR-019**: Only the apartment admin MUST be able to change apartment default settings.
- **FR-020**: Each block MUST be able to override any individual apartment default setting; a block's effective value for each setting is its override if one exists, otherwise the current apartment value.
- **FR-021**: Block overrides of any setting, including money settings such as fixed monthly maintenance and tanker rate, MUST be changeable by the block admin of that block and by the apartment admin (who may also act as a block admin). Every override change is audited (FR-029).
- **FR-022**: The settings screen MUST show, for each setting, the effective value and whether it comes from the apartment or is overridden by the block, and MUST let an authorised admin remove an override.
- **FR-023**: The system MUST validate settings: fixed maintenance and tanker rate are rupee amounts of zero or more with at most 2 decimal places; tanker capacity is greater than 0 KL and at most 50 KL, with at most 3 decimal places (whole litres); meter digits is a whole number from 4 to 8; billing day is a whole number from 1 to 28.
- **FR-024**: Settings changes MUST apply only to bills and tanker entries created after the change and MUST NEVER alter data of closed months.

**Meters**

- **FR-025**: Each flat's meter MUST have its own digit count (4 to 8), pre-filled from the block's effective meter-digits value when the flat is added, and its own starting reading in whole litres.
- **FR-026**: The starting reading MUST be a whole number from 0 up to the meter's maximum (10 to the power of the digit count, minus 1; e.g. 99999 for 5 digits) and MUST be stored exactly as entered (as litres) and displayed padded with leading zeros to the digit count.
- **FR-027**: Once a flat has any monthly reading recorded, its meter digit count and starting reading MUST NOT be edited directly; changes are made through a meter replacement (defined in the meter readings feature).
- **FR-028**: Changing the block or apartment meter-digits setting MUST NOT change the digit count of existing flats.

**Audit**

- **FR-029**: Every add, edit, deactivation, deletion, invitation and settings change MUST be recorded with who made it, when, and the old and new values. Audit records MUST NOT be editable or deletable by any app role.

**Block admin handover**

- **FR-030**: A block MUST have at most one active block admin at a time.
- **FR-031**: The apartment admin and the current block admin MUST be able to hand the block admin role to the joined owner of a flat in that block. The previous block admin's admin role MUST end immediately; any owner access they hold MUST remain. Owners and people outside the block MUST NOT be chosen or able to hand over.
- **FR-032**: When an owner replacement (FR-016) ends the access of a person who is that block's admin, their block admin role MUST also end, and the admin MUST be warned of this before saving. The next owner who joins that flat MUST become block admin automatically, unless another block admin has been appointed in the meantime.
- **FR-033**: Handover and owner replacement MUST NOT change anyone's apartment admin role. Every handover is audited (FR-029).

### Key Entities

- **Apartment Settings**: The default values for one apartment — fixed monthly maintenance, tanker capacity (KL), tanker rate, meter digits, billing day.
- **Block Settings Override**: Optional per-block values for any of the apartment settings; an absent value means "use the apartment value".
- **Flat**: A home in one block — flat number (unique within the block), active/inactive status; belongs to one block.
- **Owner Contact**: The owner details recorded on a flat — name, email, mobile number; private to admins.
- **Meter**: The water meter installed in a flat — digit count and starting reading (litres); later replaced via meter replacement.
- **Owner Invitation**: An invitation linking an email to a flat — status (pending, accepted, cancelled, expired), sent date, expiry date. Admins see each flat as "not invited", "invited", "joined" or "invite expired" (derived; see data-model.md).
- **Owner Membership**: The link between a signed-in user and a flat they own, granting read-only access to that block.
- **Block Admin Membership**: The link making a user the single block admin of a block; it can be handed to a joined owner and ends when its holder's flat is replaced.
- **Audit Entry**: A record of a change — who, when, what record, old values, new values.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A block admin can add one flat with owner and meter details in under 1 minute, and a 30-flat block in under 30 minutes.
- **SC-002**: An invited owner can go from receiving the invitation to seeing their block in the app in under 3 minutes, in no more than 3 steps.
- **SC-003**: 100% of attempts to read or change flats or settings outside the user's apartment or block are refused, verified by automated tests covering cross-apartment, cross-block, owner-write and owner-privacy cases.
- **SC-004**: 0 cases where an owner can see another owner's email or mobile number.
- **SC-005**: A newly created apartment can add its first flat and be ready for billing without changing any setting other than the tanker rate.
- **SC-006**: 100% of flat, invitation and settings changes appear in the audit trail with who, when, and old and new values.
- **SC-007**: 90% of first-time block admins complete adding a flat and sending an invitation without help.

## Assumptions

- Feature 1 (apartments, blocks, roles and sign-in) is not built yet. This feature creates the minimal apartments, blocks and memberships it needs, plus a temporary sign-in screen; Feature 1 later extends them (default "Main" block, suspension, support access, full sign-in) without recreating them.
- An apartment admin can do everything a block admin can do in any block of their apartment.
- Each flat records one owner contact; co-owners and tenants are out of scope for this feature.
- Owner email is optional so that owners without email can still be billed; such owners simply cannot be invited until an email is added.
- Invitations are sent by email only, since email and Google sign-in are available on all plans; SMS invitations are out of scope (SMS costs money).
- The default tanker rate has no sensible universal value, so it starts empty and the admin fills it in.
- Billing day is limited to 1–28 so it exists in every month; the bill for a month is still generated for the previous month as described in the requirements.
- Meter digit range 4–8 and tanker capacity up to 50 KL cover real domestic meters and water tankers.
- Appointing the first block admin of a block belongs to Feature 1; this feature only covers handing the role over afterwards.
- Bulk import of flats (e.g. from a spreadsheet) is out of scope for this feature.
- The free-plan limit of 30 flats is enforced here because flats are created here; plan management itself belongs to the notifications and plans feature.

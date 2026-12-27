# Feature Specification: Block Payment Details and Payments

**Feature Branch**: `007-block-payments`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Everything in this feature belongs to the selected block. The block admin saves the association's payment details: account name, bank name, account number, IFSC, UPI ID and a UPI QR code image. Every owner sees these on their bill. A Pay via UPI button opens the owner's UPI app with the bill amount and a note containing flat number and month already filled in. After paying, the owner taps I have paid, enters the UPI transaction reference and can attach a screenshot. The admin reviews these against the bank statement and marks the flat as paid or rejects it with a reason. The admin can also record cash payments directly. Only admins can change payment details; every change is logged and all owners in the block are notified."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin saves the block's payment details; owners see them on the bill (Priority: P1)

The block admin enters the association's account name, bank name, account number, IFSC, UPI ID and uploads the UPI QR code image. Every owner in the block sees these details on their bill so they know where to pay.

**Why this priority**: Owners cannot pay without knowing where to pay. Everything else in this feature depends on these details.

**Independent Test**: As the block admin, save payment details; as an owner, open your bill and see the same details and QR code; as an owner, confirm you cannot change them.

**Acceptance Scenarios**:

1. **Given** a block with no payment details, **When** the admin saves account name "Green Meadows Block A Association", bank "State Bank of India", account number, IFSC "SBIN0001234", UPI ID "greenmeadowsa@sbi" and a QR image, **Then** the details are saved and shown on every owner's bill in that block.
2. **Given** an IFSC that is not 11 characters in the pattern 4 letters, "0", 6 letters or digits, or a UPI ID without "@", **When** the admin saves, **Then** saving is blocked with a plain-language message.
3. **Given** a block with no payment details yet, **When** an owner opens their bill, **Then** they see "Payment details have not been added yet. Please contact your block admin." and no Pay button.
4. **Given** an owner, **When** they try to change payment details by any means, **Then** the change is refused.

---

### User Story 2 - Owner pays by UPI and reports the payment (Priority: P1)

The owner opens their bill and taps "Pay via UPI". Their UPI app opens with the association's UPI ID, the bill amount and a note such as "A-101 Nov 2026 maintenance" already filled in. After paying, the owner returns, taps "I have paid", enters the UPI transaction reference and can attach a screenshot. The bill shows "Payment submitted – waiting for verification".

**Why this priority**: This is how most owners will pay. It removes typing mistakes in amount and note and gives the admin a reference to verify.

**Independent Test**: As an owner on a phone with a UPI app, tap Pay via UPI and confirm the amount, UPI ID and note are pre-filled; submit "I have paid" with a reference and confirm the bill shows the pending status.

**Acceptance Scenarios**:

1. **Given** an owner with a November 2026 bill of Rs 2,996 for flat A-101, **When** they tap "Pay via UPI", **Then** their UPI app opens with payee "greenmeadowsa@sbi", amount Rs 2,996 and note "A-101 Nov 2026 maintenance".
2. **Given** a device with no UPI app (for example a desktop browser), **When** the owner opens the bill, **Then** the QR code and bank details are shown with a message to scan the QR from a phone, and the "I have paid" button is still available.
3. **Given** the owner paid, **When** they tap "I have paid", enter UPI reference "412345678901" and attach a screenshot, **Then** the submission is saved and the bill shows "Waiting for verification".
4. **Given** a submission is already waiting for verification, **When** the owner tries to submit another for the same bill, **Then** they are told a payment is already waiting for the admin.
5. **Given** a UPI reference that was already used for another payment in the block, **When** the owner submits it, **Then** it is refused with "This transaction reference has already been used."

---

### User Story 3 - Admin verifies or rejects payments (Priority: P1)

The admin opens the list of submitted payments, compares each reference and amount with the bank statement, and marks the flat as paid, or rejects the submission with a reason. The owner sees "Paid" or "Rejected: <reason>" and can submit again after a rejection.

**Why this priority**: Money is only counted as collected after the admin confirms it. Without verification, the block's balance cannot be trusted.

**Independent Test**: Submit a payment as an owner; as the admin, verify one and reject another with a reason; confirm the owner sees each outcome and can resubmit the rejected one.

**Acceptance Scenarios**:

1. **Given** two submissions waiting, **When** the admin opens "Verify payments", **Then** they see each flat number, month, amount, UPI reference, submitted date and screenshot (if any).
2. **Given** a waiting submission, **When** the admin marks it paid, **Then** the flat's bill shows "Paid" with the date, and the amount counts as collected.
3. **Given** a waiting submission, **When** the admin rejects it with reason "Reference not found in bank statement", **Then** the owner's bill shows "Rejected: Reference not found in bank statement" and the "I have paid" button is available again.
4. **Given** the admin tries to reject without a reason, **Then** rejecting is blocked.

---

### User Story 4 - Admin records a cash payment (Priority: P2)

An owner pays in cash. The admin finds the flat's bill and records a cash payment with the amount and date received and an optional note. The bill is marked paid immediately.

**Why this priority**: Some owners, often older residents, pay in cash. It is less common than UPI, so it comes after the UPI flow.

**Independent Test**: As the admin, record a cash payment for a flat; confirm the bill shows "Paid (cash)" and the amount counts as collected; as an owner, confirm you cannot record cash payments.

**Acceptance Scenarios**:

1. **Given** flat A-102's November 2026 bill of Rs 3,100 is unpaid, **When** the admin records cash of Rs 3,100 received on 3 December 2026, **Then** the bill shows "Paid (cash) on 3 Dec 2026".
2. **Given** a bill already paid, **When** the admin tries to record another payment for it, **Then** they are told it is already paid.
3. **Given** a submission is waiting for the same bill, **When** the admin records cash, **Then** they must first reject or resolve the waiting submission.

---

### User Story 5 - Payment detail changes are logged and owners are told (Priority: P2)

When an admin changes any payment detail, the change is recorded with who changed it, when, and the old and new values, and every owner in the block sees a clear notice the next time they open the app: "Payment details for your block changed on <date>. Check them before paying."

**Why this priority**: Changing where money goes is the most sensitive action in the app. Owners must be warned so a mistake or misuse is noticed quickly.

**Independent Test**: Change the UPI ID as the admin; confirm the change appears in the history with old and new values; as each owner, confirm the notice appears once and can be dismissed.

**Acceptance Scenarios**:

1. **Given** saved payment details, **When** the admin changes the UPI ID, **Then** the history shows the old and new UPI ID, who changed it and when.
2. **Given** the change above, **When** any owner of the block opens the app, **Then** they see the change notice until they dismiss it.
3. **Given** the admin saves the form without changing anything, **Then** no change is logged and no owner is notified.

---

### Edge Cases

- A bill is regenerated (feature 004) after an owner submitted a payment for the old amount: the submission keeps the amount the owner reported; the admin sees both amounts and decides.
- The owner pays a different amount than the bill (for example rounded up): the owner reports the amount actually paid; the admin can verify it; a bill is "Paid" only when verified payments cover the bill total, otherwise "Partly paid" showing the remaining amount.
- The QR image upload fails: payment details are not saved half-way; the admin is told and can retry.
- A very large QR or screenshot image is chosen: it is reduced in size before upload.
- An owner of two flats sees and pays each flat's bill separately.
- The admin verifies a payment and later finds it was wrong: they can undo the verification with a reason while the collection month is open; the change is logged.
- A user from another block or apartment, or the super admin without support access, tries to read payment details or payments: refused.
- Owners see their own flat's payments only; they do not see other owners' references, screenshots or payment status.
- The month in which the money was collected is closed: verifying, undoing or recording cash dated in that month is refused.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each block MUST have at most one set of payment details: account name, bank name, account number, IFSC, UPI ID and an optional UPI QR code image.
- **FR-002**: Only the block's admin (or the apartment admin) MUST be able to add or change payment details; this MUST be enforced by the system's data layer, not only by screens.
- **FR-003**: The system MUST validate IFSC (11 characters: 4 letters, "0", 6 letters or digits), account number (9–18 digits), UPI ID (name@handle) and required account and bank names.
- **FR-004**: Every owner of the block MUST see the payment details and QR code on their bill; when none exist, the bill MUST say so and hide the Pay button.
- **FR-005**: "Pay via UPI" MUST open the owner's UPI app with payee UPI ID, payee name, the amount still due on the bill and the note "<flat number> <Mon YYYY> maintenance" pre-filled.
- **FR-006**: The owner MUST be able to submit "I have paid" with the amount paid (defaulting to the amount due), the payment date, a UPI transaction reference (12 digits) and an optional screenshot.
- **FR-007**: A UPI reference MUST be unique among the block's payments.
- **FR-008**: A bill MUST NOT have more than one submission waiting for verification at a time.
- **FR-009**: The admin MUST see all waiting submissions for the block with flat, month, amount, reference, date and screenshot, and MUST be able to verify or reject each; rejecting MUST require a reason.
- **FR-010**: The admin MUST be able to record a cash payment for a bill with amount, date received and optional note; it is verified at once.
- **FR-011**: Each bill MUST show one status: Unpaid, Waiting for verification, Partly paid (with amount remaining), Paid (with method and date), or Rejected (with reason, until a new submission).
- **FR-012**: Only verified payments MUST count as collected, in the month of the payment date.
- **FR-013**: The admin MUST be able to undo a verification with a reason while the payment's month is open.
- **FR-014**: No payment MAY be verified, undone or recorded in a closed month, by any role.
- **FR-015**: Every change to payment details and every payment action (submit, verify, reject, undo, cash) MUST be logged with who, when and the old and new values.
- **FR-016**: When payment details change, every owner of the block MUST see a notice in the app until they dismiss it.
- **FR-017**: Owners MUST see only their own flats' payments and statuses; they MUST NOT see other owners' references, screenshots or statuses.
- **FR-018**: QR images and screenshots MUST be reduced in size before storage; QR images are readable by block members, screenshots only by the submitting owner and the block's admins.
- **FR-019**: Amounts due and paid totals MUST be calculated on the server.

### Key Entities

- **Payment details**: one per block: account name, bank name, account number, IFSC, UPI ID, QR image, last changed by and when.
- **Payment**: money for one flat's bill: bill (flat and month), method (UPI or cash), amount, payment date, UPI reference, screenshot, status (waiting, verified, rejected), rejection or undo reason, who submitted and who verified, and when.
- **Bill payment status**: derived per bill from its verified payments and any waiting or rejected submission.
- **Payment details notice**: per owner, whether they have seen the latest change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An owner can go from opening their bill to a submitted "I have paid" in under 2 minutes, excluding time spent in the UPI app.
- **SC-002**: 100% of UPI payments opened from the app carry the correct amount and the flat-and-month note.
- **SC-003**: An admin can verify or reject one submission in under 30 seconds.
- **SC-004**: Collected totals always equal the sum of verified payments, to the paisa.
- **SC-005**: 100% of payment-detail changes are logged and shown to every owner of the block.
- **SC-006**: 100% of attempts by owners, other blocks, other apartments or the super admin without support access to change payment details or read other flats' payments are refused.

## Assumptions

- Bills come from feature 004; this feature reads each bill's total and adds payments to it.
- Owners see only their own payment status (project default); a block-wide unpaid list is admin-only here (owner block summary comes in feature 008).
- In-app notices are used now; push notifications for these events come in feature 009.
- Money collected counts in the month of the payment date (used by the balance in feature 007).
- Month closing belongs to feature 007; until then every month is open.
- UPI transaction references are 12 digits, which is the standard UPI format.
- No payment gateway or automatic bank reconciliation: verification is manual against the bank statement, keeping the app free to run.
- The account number is shown in full to owners of the block because they need it to pay by bank transfer.

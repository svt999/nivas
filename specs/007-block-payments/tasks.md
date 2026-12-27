# Tasks: Block Payment Details and Payments

**Input**: Design documents from `/specs/007-block-payments/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required by constitution Principle IX — included per story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 payment details · US2 owner pays and reports · US3 admin verifies/rejects/undoes · US4 cash · US5 change log and owner notice

## Path Conventions

Single Expo project: `app/`, `src/`, `__tests__/`; backend in `supabase/migrations/` and `supabase/tests/`.

**Migration numbering note**: plan.md lists 0029–0031; to keep stories independently shippable they are split per story as 0029–0033 below.

**Implementation notes (differences from the contracts)**:
- The bill-level "already paid" error is `BILL_ALREADY_PAID`, not `ALREADY_PAID`, because `ALREADY_PAID` already means "this contract is already paid" for AMCs (feature 006).
- `my_bill_payments` takes the block: `my_bill_payments(p_block_id, p_month default null)`; with no month it returns each owned flat's latest bill.
- Every payment write (submit, verify, reject, undo, cash) and the details save are SECURITY DEFINER functions; `authenticated` has select-only grants on the new tables.
- Payment-details history hides bookkeeping columns (`changed_at`, `changed_by`, timestamps). The admin who made a change is not shown the owner notice.
- Jest tests were combined into `__tests__/features/payments/logic.test.ts` (status labels, UPI link, schemas) and `PaymentComponents.test.tsx` (bill card, report form, details form, waiting item, reason and cash dialogs) instead of one file per task.
- pgTAP files 120–123 are written but have not been run (no Docker on this machine) — see T048.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Move pick/shrink/upload helpers from src/features/expenses/receipts.ts into shared src/lib/photos.ts (add `keepPng` option that resizes only above 1024 px and keeps PNG, research R8); make receipts.ts a thin wrapper and keep __tests__/features/expenses passing
- [X] T002 [P] Add error codes and messages from contracts/database-api.md (INVALID_ACCOUNT_NAME, INVALID_BANK_NAME, INVALID_ACCOUNT_NUMBER, INVALID_IFSC, INVALID_UPI_ID, INVALID_QR_PATH, INVALID_SCREENSHOT_PATH, NO_PAYMENT_DETAILS, INVALID_UPI_REF, DUPLICATE_UPI_REF, INVALID_PAYMENT_DATE, PAYMENT_WAITING, ALREADY_PAID message reuse check, REASON_REQUIRED, INVALID_STATE) to src/lib/errors.ts

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T003 [P] Bill payment status labels and chip tones (Unpaid, Waiting for verification, Partly paid · ₹X due, Paid, Paid (cash), Rejected) in src/features/payments/status.ts
- [X] T004 [P] Jest test for status labels in __tests__/features/payments/status.test.ts

**Checkpoint**: shared helpers ready.

---

## Phase 3: User Story 1 - Admin saves payment details; owners see them (Priority: P1) 🎯 MVP

**Goal**: One set of validated payment details and QR per block, readable by every block member, writable only by admins.

**Independent Test**: Admin saves details with QR; owner sees them; owner change refused; other block cannot read.

### Tests for User Story 1

- [X] T005 [P] [US1] pgTAP: save_payment_details validation (IFSC uppercased, UPI ID lowercased, bad IFSC/account/UPI/names refused), upsert keeps one row, QR path must be in this block's folder, in supabase/tests/120_payment_details.test.sql
- [X] T006 [P] [US1] pgTAP: payment details read by block admin, apartment admin and owners; write refused for owners, other block, other apartment, super admin; in supabase/tests/122_payments_access.test.sql (details section)
- [X] T007 [P] [US1] pgTAP: `payment-qr` bucket private, members read, admins write, forged paths refused, in supabase/tests/123_payment_storage.test.sql (qr section)
- [X] T008 [P] [US1] Jest: payment details Zod schema (IFSC, account number, UPI ID) in __tests__/features/payments/schemas.test.ts
- [X] T009 [P] [US1] RNTL: PaymentDetailsForm validation and submit, read-only PaymentDetailsCard, in __tests__/features/payments/PaymentDetailsForm.test.tsx

### Implementation for User Story 1

- [X] T010 [US1] Create table `block_payment_details` per data-model.md `block_payment_details.block_id`, `block_payment_details.apartment_id`, `block_payment_details.account_name`, `block_payment_details.bank_name`, `block_payment_details.account_number`, `block_payment_details.ifsc`, `block_payment_details.upi_id`, `block_payment_details.qr_path`, `block_payment_details.changed_at`, `block_payment_details.changed_by`; audit trigger with row id `block_id`; RLS (select members, insert/update admins, no delete); `save_payment_details` (normalises case, no-op when unchanged, sets changed_at/by); `payment-qr` bucket and storage policies; in supabase/migrations/0029_payment_details.sql
- [X] T011 [P] [US1] Zod schema for payment details in src/features/payments/schemas.ts
- [X] T012 [US1] Query hooks: usePaymentDetails, useSavePaymentDetails (upload QR via src/lib/photos.ts with keepPng, then save; remove uploaded file on failure), QR signed URL, in src/features/payments/api.ts
- [X] T013 [P] [US1] PaymentDetailsForm (fields + QR pick/preview/remove) and PaymentDetailsCard (read-only, QR image, copy-friendly text) in src/features/payments/components/PaymentDetailsForm.tsx and src/features/payments/components/PaymentDetailsCard.tsx
- [X] T014 [US1] Screen app/(app)/blocks/[blockId]/payment-details.tsx (admin form, members read-only) and a "Payment details" link in app/(app)/settings.tsx

**Checkpoint**: quickstart scenario 1.

---

## Phase 4: User Story 2 - Owner pays by UPI and reports it (Priority: P1)

**Goal**: Owner sees amount due and status, opens a pre-filled UPI link, and reports payment with a unique 12-digit reference and optional screenshot.

**Independent Test**: Owner opens Pay, link has correct pa/pn/am/tn; submits "I have paid"; second submission and duplicate reference refused; another flat's owner cannot see it.

### Tests for User Story 2

- [X] T015 [P] [US2] pgTAP: submit_payment rules (owner of flat only, amount > 0, date not in future, 12-digit ref, NO_PAYMENT_DETAILS, PAYMENT_WAITING, DUPLICATE_UPI_REF incl. reuse allowed after rejection, ALREADY_PAID), my_bill_payments due/status/upi_amount from paise, in supabase/tests/121_payments_rpcs.test.sql (submit section)
- [X] T016 [P] [US2] pgTAP: owner reads only own flat payments; other-flat owner, other block, other apartment, super admin read nothing; direct table writes refused, in supabase/tests/122_payments_access.test.sql (payments section)
- [X] T017 [P] [US2] pgTAP: `payment-screenshots` bucket — flat owner and admins read/insert, other-flat owner refused, in supabase/tests/123_payment_storage.test.sql (screenshot section)
- [X] T018 [P] [US2] Jest: UPI link and note builder (encoding, "A-101 Nov 2026 maintenance", amount text passed through unchanged) in __tests__/features/payments/upi.test.ts
- [X] T019 [P] [US2] RNTL: BillPaymentCard hides Pay without details or when nothing due, shows QR fallback text; ReportPaymentForm validation and submit, in __tests__/features/payments/PayScreen.test.tsx

### Implementation for User Story 2

- [X] T020 [US2] Create table `payments` per data-model.md `payments.apartment_id`, `payments.block_id`, `payments.flat_id`, `payments.bill_id`, `payments.method`, `payments.amount_paise`, `payments.paid_on`, `payments.upi_ref`, `payments.screenshot_path`, `payments.note`, `payments.status`, `payments.reason`, `payments.submitted_by`, `payments.reviewed_by`, `payments.reviewed_at`; partial unique indexes (research R4); closed-month guard (research R5); audit; RLS select only; revoke writes from authenticated; `submit_payment` (definer); `my_bill_payments(month)` (latest bill per owned flat when month null) returning due/status/upi_amount; `payment-screenshots` bucket and policies; in supabase/migrations/0030_payments.sql
- [X] T021 [P] [US2] UPI helpers `upiNote(flatNumber, month)` and `upiLink(details, amountText, note)` using encodeURIComponent, no money maths, in src/features/payments/upi.ts
- [X] T022 [P] [US2] Zod schema for "I have paid" (amount rupees ≤ 2 decimals, date YYYY-MM-DD not after today, 12-digit ref) in src/features/payments/schemas.ts
- [X] T023 [US2] Hooks useMyBillPayments, useSubmitPayment (screenshot upload first via src/lib/photos.ts, removed on failure) in src/features/payments/api.ts
- [X] T024 [P] [US2] BillPaymentCard (SummaryCard with due, PaymentStatusChip, Pay via UPI with Linking.openURL and fallback text, I have paid button, payment history with reasons) and PaymentStatusChip in src/features/payments/components/BillPaymentCard.tsx and src/features/payments/components/PaymentStatusChip.tsx
- [X] T025 [P] [US2] ReportPaymentForm in src/features/payments/components/ReportPaymentForm.tsx
- [X] T026 [US2] Owner screens app/(app)/blocks/[blockId]/pay/index.tsx (each owned flat's bill card + PaymentDetailsCard) and app/(app)/blocks/[blockId]/pay/report.tsx
- [X] T027 [US2] Owner "Pay" tile opens /blocks/{id}/pay in src/components/navigation.ts; update __tests__/components/Navigation.test.tsx and __tests__/features/home/Home.test.tsx

**Checkpoint**: quickstart scenarios 2 (without notice), 3, 4, 5, 7, 10.

---

## Phase 5: User Story 3 - Admin verifies, rejects or undoes (Priority: P1)

**Goal**: Admin reviews waiting payments and the month overview; verify, reject with reason, undo with reason.

**Independent Test**: Verify one, reject one; owner sees Paid / Rejected: reason and can resubmit; undo in an open month works, in a closed month is refused.

### Tests for User Story 3

- [X] T028 [P] [US3] pgTAP: verify/reject/undo state rules (INVALID_STATE, REASON_REQUIRED), owner cannot call them, status/due after verify, partly paid, overpay counts as paid, closed-month refusal via stubbed month_is_closed, audit rows, block_month_collections sums verified by paid_on month, support_read_block_collections grant + log, in supabase/tests/121_payments_rpcs.test.sql (review section)
- [X] T029 [P] [US3] RNTL: Verify screen lists waiting items, Reject requires a reason, Verify calls the mutation, in __tests__/features/payments/VerifyList.test.tsx

### Implementation for User Story 3

- [X] T030 [US3] `verify_payment`, `reject_payment`, `undo_payment_verification` (definer, admin checks, sets reviewed_by/at), `waiting_payments(block)`, `block_payment_overview(block, month)`, `block_month_collections`, `support_read_block_collections`, in supabase/migrations/0031_payment_review.sql (per data-model.md `payments.status`, `payments.reason`)
- [X] T031 [US3] Hooks useWaitingPayments, usePaymentOverview, useVerifyPayment, useRejectPayment, useUndoVerification, screenshot signed URL, in src/features/payments/api.ts
- [X] T032 [P] [US3] WaitingPaymentItem (flat, month, amount vs bill total, ref, date, screenshot thumbnail, Verify/Reject) and ReasonDialog in src/features/payments/components/WaitingPaymentItem.tsx and src/features/payments/components/ReasonDialog.tsx
- [X] T033 [US3] Admin screen app/(app)/blocks/[blockId]/payments.tsx (Waiting section + month overview with MonthPicker, Undo on verified)
- [X] T034 [US3] Admin "Verify" tile opens /blocks/{id}/payments in src/components/navigation.ts; update navigation and home tests

**Checkpoint**: quickstart scenarios 6, 8.

---

## Phase 6: User Story 4 - Admin records a cash payment (Priority: P2)

**Goal**: Admin records cash for a bill; it is verified at once.

**Independent Test**: Record cash → Paid (cash); already-paid and waiting bills refused; owner cannot record cash.

- [X] T035 [P] [US4] pgTAP: record_cash_payment (verified immediately, ALREADY_PAID, PAYMENT_WAITING, closed month, owner refused) appended to supabase/tests/121_payments_rpcs.test.sql
- [X] T036 [US4] `record_cash_payment(bill_id, amount, paid_on, note)` in supabase/migrations/0032_cash_payments.sql (per data-model.md `payments.method`, `payments.note`)
- [X] T037 [P] [US4] CashDialog (amount pre-filled with due, date today, note) in src/features/payments/components/CashDialog.tsx
- [X] T038 [US4] useRecordCash hook in src/features/payments/api.ts and "Record cash" action in app/(app)/blocks/[blockId]/payments.tsx
- [X] T039 [P] [US4] RNTL: CashDialog validation and submit in __tests__/features/payments/CashDialog.test.tsx

**Checkpoint**: quickstart scenario 9.

---

## Phase 7: User Story 5 - Detail changes logged and owners notified (Priority: P2)

**Goal**: History of payment-detail changes for admins; each owner sees a one-time notice after a change.

**Independent Test**: Change UPI ID → history shows old/new and actor; owners see notice until dismissed; unchanged save adds nothing.

- [X] T040 [P] [US5] pgTAP: history old/new values and actor; unchanged save writes no audit row and does not change changed_at; notice shown until ack, shown again after a new change; acks only own rows; in supabase/tests/120_payment_details.test.sql (history section)
- [X] T041 [US5] Table `payment_detail_acks` (per data-model.md `payment_detail_acks.user_id`, `payment_detail_acks.block_id`, `payment_detail_acks.seen_at`), RLS own rows, `payment_details_notice`, `ack_payment_details`, `payment_details_history`, in supabase/migrations/0033_payment_notices.sql
- [X] T042 [US5] Hooks usePaymentDetailsNotice, useAckPaymentDetails, usePaymentDetailsHistory in src/features/payments/api.ts
- [X] T043 [P] [US5] DetailsChangedNotice banner in src/features/payments/components/DetailsChangedNotice.tsx; show on owner home src/features/home/OwnerHome.tsx and the Pay screen
- [X] T044 [US5] Change history card on app/(app)/blocks/[blockId]/payment-details.tsx
- [X] T045 [P] [US5] RNTL: notice shows and dismisses in __tests__/features/payments/DetailsChangedNotice.test.tsx; update OwnerHome mocks in __tests__/features/home/Home.test.tsx

**Checkpoint**: quickstart scenarios 2, 11.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T046 [P] Seed payment details for block A and one waiting payment in supabase/seed.sql
- [X] T047 Run `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check src __tests__ app`, `npx jest`
- [ ] T048 Run `npm run db:reset` and `npm run db:test` (needs Docker), then walk through specs/007-block-payments/quickstart.md on web and an Android phone browser

---

## Dependencies & Execution Order

### Phase Dependencies

Setup (T001–T002) → Foundational (T003–T004) → US1 → US2 → US3 → US4 → US5 → Polish.

### User Story Dependencies

- **US1**: none — MVP slice (details visible to owners).
- **US2**: needs US1 (NO_PAYMENT_DETAILS check, details card on Pay screen).
- **US3**: needs US2 (payments table).
- **US4**: needs US3 (admin payments screen).
- **US5**: needs US1 only; can run in parallel with US2–US4.

### Within Each User Story

Tests first → migration → schemas/helpers → hooks → components → screens.

### Parallel Opportunities

- T002 with T001; T003/T004.
- US1 tests T005–T009 together; T011 and T013 together.
- US2 tests T015–T019; T021, T022, T024, T025.
- US3 T028, T029; US5 can be built alongside US2–US4 by another person.

## Parallel Example: User Story 2

```text
T015 121_payments_rpcs.test.sql (submit)
T016 122_payments_access.test.sql (payments)
T017 123_payment_storage.test.sql (screenshots)
T018 upi.test.ts
T019 PayScreen.test.tsx
```

## Implementation Strategy

### MVP First

US1 + US2 + US3 (T001–T034): owners can pay and admins can confirm. Then US4 (cash) and US5 (notices).

### Incremental Delivery

Each checkpoint maps to quickstart scenarios and is shippable on its own.

## Notes

- No client money maths: due, status and UPI amount text come from the database.
- Push notifications for these events belong to feature 009.

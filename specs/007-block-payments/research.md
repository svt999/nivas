# Research: Block Payment Details and Payments

All Technical Context unknowns are resolved. No NEEDS CLARIFICATION remain.

## R1. Payments attach to bills; bill ids are stable

- **Decision**: `payments.bill_id` references `bills(id)` (with `flat_id`, `block_id`, `apartment_id` copied and kept consistent by composite FKs). Feature 004 regenerates bills with `on conflict (flat_id, billing_month) do update`, so a bill keeps its id when regenerated.
- **Rationale**: Payments survive bill regeneration; the admin sees the current bill total next to what the owner reported (spec edge case).
- **Alternatives**: Key payments by (flat, month) only — rejected: loses the link if a bill is deleted and blurs which total was due.

## R2. Status derived on the server, money in paise

- **Decision**: `payments.amount_paise` (bigint > 0). A bill's status and amount due come from `bill_payment_summary` logic in SQL: `verified = sum(amount_paise) where status = 'verified'`, `due = greatest(total_paise - verified, 0)`, status = `paid` (verified ≥ total), `waiting` (a waiting row exists), `partly_paid` (0 < verified < total), `rejected` (latest row rejected, nothing waiting), else `unpaid`.
- **Rationale**: Principle VI; FR-011, FR-019; SC-004.
- **Alternatives**: Store a status column on bills — rejected: two sources of truth.

## R3. All payment writes through SECURITY DEFINER functions

- **Decision**: `authenticated` has no insert/update/delete on `payments` (like `bills`). Functions check roles explicitly: `submit_payment` (owner of the flat, or admin), `verify_payment`, `reject_payment`, `undo_payment_verification`, `record_cash_payment` (admins). RLS select: block admins, or the flat's owner (`is_flat_owner`).
- **Rationale**: Owners must create rows but only in state `waiting` with their own flat; a policy with column conditions is harder to audit than one function. Owners never see other flats' payments (FR-017).
- **Alternatives**: Invoker RPCs + insert policy for owners — rejected for the reason above.

## R4. Uniqueness and one-at-a-time rules in the database

- **Decision**: Partial unique indexes: `(block_id, upi_ref) where status <> 'rejected'` (FR-007; a rejected reference may be re-entered after a typo) and `(bill_id) where status = 'waiting'` (FR-008). Cash while waiting is refused (`PAYMENT_WAITING`).
- **Rationale**: Holds under concurrent taps; errors map to plain messages.

## R5. Undo and closed months

- **Decision**: Undo sets a verified payment to `rejected` with the undo reason (shown to the owner as "Rejected: reason"). A BEFORE trigger refuses inserting, verifying, rejecting a verified row, or changing amount/date of a verified row when `month_is_closed(block, month of paid_on)` (FR-014). Collected money counts in the month of `paid_on` (FR-012).
- **Rationale**: Principle VIII; one fewer status keeps owner screens simple.

## R6. Payment details: one row per block, audited, owners notified

- **Decision**: `block_payment_details` with `block_id` as primary key; audit trigger uses `block_id` as row id. `save_payment_details` (admin, invoker) upserts and only writes when something changed, so an unchanged save logs nothing and notifies nobody (spec US5 #3). `changed_at` is set on each real change. `payment_detail_acks (user_id, block_id, seen_at)`; owners see a notice while `changed_at > seen_at` (or no ack) and dismiss it with `ack_payment_details`.
- **Rationale**: FR-015, FR-016 without a push service (push arrives in feature 009 and can read the same `changed_at`).
- **Validation**: IFSC `^[A-Z]{4}0[A-Z0-9]{6}$` (uppercased), account number `^\d{9,18}$`, UPI ID `^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$`, names 1–100 chars.

## R7. UPI deep link, web-first

- **Decision**: Server returns `upi_amount` as text with 2 decimals (`to_char(due/100.0)` computed from paise in SQL) so the client does no money maths. The client builds `upi://pay?pa=<upi_id>&pn=<account_name>&am=<upi_amount>&cu=INR&tn=<flat> <Mon YYYY> maintenance` (URL-encoded) and opens it with `Linking.openURL`. The QR image and bank details are always shown below the button.
  - On Android (browser or app) the `upi://` link opens the UPI app chooser.
  - On iPhone Safari and desktop browsers it may not open anything; the screen says "If no UPI app opened, scan the QR code from your phone or pay by bank transfer", and "I have paid" stays available (spec US2 #2). No user-agent sniffing.
- **Rationale**: Constitution I (free, no gateway); web-first; same code on native later.
- **Alternatives**: Payment gateway with automatic confirmation — rejected (fees, Principle I).

## R8. Photos: shared compression, two private buckets

- **Decision**: Move pick/shrink/upload helpers from `src/features/expenses/receipts.ts` to a shared `src/lib/photos.ts` (receipts keep working). Buckets:
  - `payment-qr` (private, 1 MB, JPEG/PNG): path `{apartment_id}/{block_id}/qr-{ts}.{ext}`; block members read, admins write. QR codes stay PNG when possible because JPEG compression can blur them: resize only if > 1024 px, keep PNG.
  - `payment-screenshots` (private, 1 MB, JPEG): path `{apartment_id}/{block_id}/{flat_id}/{ts}-{rand}.jpg`; read and insert by the flat's owner or block admins (FR-018).
- **Rationale**: Free-plan storage; privacy of screenshots.

## R9. Navigation

- **Decision**: Owner "Pay" tile (currently "coming soon") opens the owner's bill payment screen; admin "Verify" tile opens the verification list; "Payment details" is added to the admin Settings screen.

## R10. Out of scope here

- Push notifications (009), month close and dashboard collections (feature 7 in the guide, spec folder 008), owner statement PDF (feature 8). Collections are exposed by a function so those features can use them.

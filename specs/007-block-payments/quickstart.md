# Quickstart: Block Payment Details and Payments

## Prerequisites

- Docker running; `npm install`; `npm run db:reset` (migrations 0029–0031 and seed with bills for block A).

## Automated checks

```text
npm run db:test   # 120_payment_details, 121_payments_rpcs, 122_payments_access, 123_payment_storage
npm test          # upi link builder, schemas, PaymentDetailsForm, PayScreen, ReportPaymentForm, VerifyList
npm run typecheck && npm run lint
```

## Manual scenarios (`npm run web`, and an Android phone browser for UPI)

| # | Steps | Expected |
|---|---|---|
| 1 | Admin → Settings → Payment details: save with IFSC "sbin0001234", UPI "GreenMeadowsA@sbi", QR | Saved as SBIN0001234 / greenmeadowsa@sbi; history shows the change |
| 2 | Owner (ba.a as owner of A-103) opens Pay | Notice "Payment details changed…"; OK dismisses it for good |
| 3 | Tap "Pay via UPI" on Android | UPI app opens: payee, amount due, note "A-103 Nov 2026 maintenance" |
| 4 | Same on desktop browser | Message to scan QR; QR and bank details visible |
| 5 | "I have paid" with ref 412345678901 + screenshot | Status "Waiting for verification"; second submit refused |
| 6 | Admin → Verify: verify it | Owner sees Paid; collections for the payment month include it |
| 7 | Submit with ref 412345678901 on another bill | "This transaction reference has already been used." |
| 8 | Admin rejects a submission without reason / with reason | Blocked / owner sees "Rejected: …" and can resubmit |
| 9 | Admin records cash for A-102 | "Paid (cash)" |
| 10 | Owner of A-103 tries to read A-102 payments; Block B admin reads Block A | Nothing returned |
| 11 | Admin saves payment details without changes | No new history row, no notice |

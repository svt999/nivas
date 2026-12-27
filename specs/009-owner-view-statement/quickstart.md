# Quickstart: Owner View and Monthly Statement

## Prerequisites

Docker running; `npm install`; `npm run db:reset` (migrations 0038–0039 + seed).

## Automated checks

```bash
npm run db:test          # pgTAP 140–142
npx jest __tests__/features/owner
npx tsc --noEmit && npx eslint . && npx prettier --check src __tests__ app
```

## Manual scenarios (phone-sized browser, signed in as a block A owner)

1. **Home**: latest bill, due, status, Pay via UPI; after the admin verifies a payment, home shows Paid and no Pay button.
2. **Bills tab**: pick November → one row per billed flat with flat number, litres and KL, water, maintenance, total; own flat first; no names, phones or emails anywhere.
3. **Block tab**: November collected, spent and closing balance equal the admin dashboard; tanker entries by date; expenses with receipts; AMC statuses.
4. **My payments**: Pay → My payments lists all own payments newest first with reasons for rejected ones.
5. **Statement**: paid apartment → Download statement for November → PDF opens with bill, payments, due and block summary; free apartment → paid-plan message.
6. **Isolation**: as a block B owner, block A's Bills and Block screens show nothing.

Field lists: [data-model.md](data-model.md); access: [contracts/access-matrix.md](contracts/access-matrix.md).

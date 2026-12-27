# Quickstart: Expenses and AMC

## Prerequisites

- Docker running; `npm install` (adds `expo-image-picker`, `expo-image-manipulator`).
- `npm run db:reset` applies migrations 0024–0026 and seed data (one apartment, Blocks A and B, an admin and an owner per block).

## Automated checks

```text
npm run db:test      # pgTAP: 110_spending_calculations, 111_expense_amc_rpcs, 112_expense_amc_access, 113_receipts_storage
npm test             # Jest/RNTL: schemas, amc date helper, ExpenseForm, AmcForm, MarkPaidDialog, reminder card
npm run typecheck && npm run lint
```

## Manual scenarios (web: `npm run web`)

| # | Steps | Expected |
|---|---|---|
| 1 | Block A admin → Expenses → Dec 2026 → add Watchman salary ₹12,000 on 5 Dec with receipt photo | Listed; Watchman salary and month total = ₹12,000; photo opens |
| 2 | Add "Other" with no note | Blocked: "Add a short note for 'Other'." |
| 3 | Add expense dated 2 Jan 2027 while Dec selected | Blocked: date not in month |
| 4 | AMC → add Lift, ABC Elevators, 1 Jan–31 Dec 2027, ₹36,000 | Unpaid; not in any month's spending |
| 5 | Mark paid on 20 Dec 2026 | Dec 2026 spending shows Lift AMC ₹36,000; Jan does not |
| 6 | Mark unpaid | Removed from Dec spending; history shows both changes |
| 7 | Generator AMC ending 20 Jan 2027 (today 27 Dec 2026) | Home shows reminder "24 days left"; owner sees none |
| 8 | Add a newer Generator AMC | Reminder disappears |
| 9 | Contract ended 31 Dec 2026, mark paid 15 Feb 2027 | Dialog pre-fills 15 Feb 2027 – 14 Feb 2028; counts in Feb 2027 |
| 10 | Super admin without grant calls `update_amc_dates` | Refused; with grant: succeeds and a `used` log row exists |
| 11 | Owner of Block A or admin of Block B tries any write / reads Block A from B | Refused |

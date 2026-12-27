# Quickstart: Block Dashboard, Balance and Month Close

## Prerequisites

Docker running; `npm install`; `npm run db:reset` (migrations 0034–0037 + seed).

## Automated checks

```bash
npm run db:test          # pgTAP 130–133
npx jest __tests__/features/dashboard
npx tsc --noEmit && npx eslint . && npx prettier --check src __tests__ app
```

## Manual scenarios (web, phone-sized browser)

Sign in as the block A admin (seed). Use November 2026 data from the spec examples.

1. **Starting balance**: open Dashboard → set ₹10,000 from October 2026. October shows opening ₹10,000.
2. **Figures**: November shows billed, collected, pending + unpaid flats, spent by category with Tankers, 23 tankers, avg ₹1,330.43, cost per KL ₹133.04, water delivered/used/difference — compare with spec US1.
3. **Carry forward**: October's closing equals November's opening.
4. **Close order**: try to close November while October is open → "Close the previous month first."
5. **Close**: close October (warnings shown if any) → chip "Closed on …"; figures unchanged after adding a December expense.
6. **Lock**: with October closed, try adding an October tanker, expense, reading, cash payment, AMC payment dated October, and undoing an October verification → each shows "This month is closed and can't be changed."
7. **Adjustment**: in November add −₹500 "Electricity entered twice in Oct", corrects October → November closing falls by ₹500; October unchanged.
8. **Report**: Reports tab → rows per month match the dashboards; totals row.
9. **Export**: paid apartment → .xlsx downloads and opens in a spreadsheet app with the same numbers; free apartment → paid-plan explanation.
10. **Access**: as an owner, `/blocks/{A}/dashboard` shows No access; block B admin cannot open block A's dashboard.

Expected values and rules: [data-model.md](data-model.md), [contracts/database-api.md](contracts/database-api.md).

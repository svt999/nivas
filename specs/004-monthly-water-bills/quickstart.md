# Quickstart: Validating Monthly Meter Readings and Water Bills

**Plan**: [plan.md](./plan.md) | **Contracts**: [contracts/](./contracts/) | **Data model**: [data-model.md](./data-model.md)

## Prerequisites

- Node.js 22, Docker Desktop running, Supabase CLI. `npm install` completed.
- Features 001 to 003 migrations applied; `.env.local` with the local Supabase URL and publishable key.

## Setup

```powershell
npx supabase start
npm run db:reset         # applies migrations through 0021 and seed.sql
npm run web              # http://localhost:8081
```

Seed provides block A of Apartment X with a block admin, flats with meters, a default fixed maintenance of ₹1,000, and a default tanker rate.

## Automated checks

```powershell
npm run db:test          # pgTAP: calculations, readings, bills, access, photos
npm test                 # Jest and component tests
npm run build:web
```

Expected: all pass.

## Manual scenarios

1. **Readings (US1)**: sign in as the block admin, open Billing. The previous month is selected; every active flat shows its previous reading. Type a current reading; litres used appears. Save, reload, and confirm it is kept.
2. **Rollover (US2)**: on a 5-digit meter with previous 92500 type 07500. Choose "Rolled over"; litres used is 15,000.
3. **Replacement (US2)**: type a lower reading, choose "Meter replaced", enter a new starting reading and a note; litres used is current minus the new start. Next month the previous reading is this month's current reading.
4. **Warnings (US3)**: enter about three times a flat's usual usage, then 0 litres used; each shows a warning, and Confirm saves.
5. **Photo (US4)**: attach a large photo; it uploads small and opens again. Another block's admin cannot open it.
6. **Generate (US5)**: add tanker deliveries for the month (23 × ₹1,400, 10 KL), give a flat 15,000 litres, generate: water ₹2,100, total ₹3,100 with ₹1,000 fixed. Change the tankers to 15 × ₹1,400 and 8 × ₹1,200: bills show "out of date"; regenerate: water ₹1,996.
7. **Changes (US6)**: after regenerating, the changed list shows old and new totals and the count unchanged; a second regeneration reports no changes.
8. **Isolation (US7)**: an owner sees only their own bill; block B's admin and Apartment Y's admin see nothing; the super admin sees nothing without a support grant.
9. **Refusals**: generating with a flat missing a reading, or with no tanker entries, is refused with the list or message.

## Expected outcome

All scenarios match the spec's acceptance scenarios, and every ❌ in the [access matrix](./contracts/access-matrix.md) has a passing database test.

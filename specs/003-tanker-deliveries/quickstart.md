# Quickstart: Validating Tanker Deliveries

**Plan**: [plan.md](./plan.md) | **Contracts**: [contracts/](./contracts/) | **Data model**: [data-model.md](./data-model.md)

## Prerequisites

- Node.js LTS, Docker Desktop running, Supabase CLI. `npm install` completed.
- Features 001 and 002 migrations applied; local env file with the local Supabase URL and anon key.

## Setup

```powershell
supabase start
supabase db reset        # applies migrations through 0018 and seed.sql
npx expo start --web
```

Seed provides block A of Apartment X with a block admin, an owner, and a default tanker rate.

## Automated checks

```powershell
supabase test db         # pgTAP: calculations, RPCs, access, closed month, audit
npm test                 # Jest and component tests
npx expo export --platform web
```

Expected: all pass; the export succeeds.

## Manual scenarios

1. **Pre-fill (US1)**: sign in as the block admin, open Tankers, add a delivery. Rate and capacity show the block defaults. Save, add another: they now show the last entry's values.
2. **Per-entry change (US1)**: enter a different rate and capacity; the block defaults on the settings screen are unchanged.
3. **Month rule (US1)**: choose a date outside the selected month; the form refuses.
4. **Summary (US2)**: add 15 tankers at ₹1,400 and 8 at ₹1,200, both 10 KL. Summary shows 23 tankers, ₹30,600, 230 KL, about ₹1,330.43 per tanker, ₹133.04 per KL. Empty month shows dashes.
5. **Edit and delete (US3)**: change and remove entries; list and summary update. Mark the month closed in the database (replace `month_is_closed` in a local test) and confirm every change is refused.
6. **History (US4)**: the edit screen and block history show who, when, old and new values, including the deleted entry.
7. **Isolation (US5)**: an owner can read but not change; block B's admin and Apartment Y's admin cannot see block A's deliveries; the super admin sees nothing without a support grant.

## Expected outcome

All scenarios match the spec's acceptance scenarios, and every ❌ in the [access matrix](./contracts/access-matrix.md) has a passing database test.

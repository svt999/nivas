# Quickstart: Validating Apartment Onboarding and Access Management

**Plan**: [plan.md](./plan.md) | **Contracts**: [contracts/](./contracts/) | **Data model**: [data-model.md](./data-model.md)

## Prerequisites

- Node.js LTS, Docker Desktop running, Supabase CLI.
- `npm install` completed. Local env file with the local Supabase URL and anon key.
- Google OAuth client ID and secret in the local Supabase config (only needed for the Google check).

## Setup

```powershell
supabase start
supabase db reset        # applies migrations 0001-0016 and seed.sql
npx expo start --web
```

Seed provides one super admin, two apartments (one `paid`, one `free`), and sample users.

## Automated checks

```powershell
supabase test db         # pgTAP: access matrix, suspension, support expiry, counts
npm test                 # Jest and component tests
npx expo export --platform web
```

Expected: all pass; the export succeeds.

## Manual scenarios

1. **Onboard (US1)**: sign in as super admin, add an apartment with name and address, enter an admin email. The apartment appears with block `Main`. The invited admin signs in and sees it.
2. **Sign-in (US2)**: magic link and Google both sign in. In the free apartment no phone option works; in the paid apartment with phone auth enabled, OTP signs in.
3. **Suspend (US3)**: suspend the free apartment. Its users are refused with the suspended message; reactivate and confirm all data is unchanged.
4. **Overview (US4)**: the super admin sees four counts and no resident rows.
5. **Blocks (US5)**: as apartment admin add a block and assign a block admin; the block admin manages only that block.
6. **Switch (US6)**: a user in two blocks sees the switcher; data changes with the selection; a single-membership user sees no switcher.
7. **Support (US7)**: grant 1 hour; the super admin opens the support view; log shows granted and used. Revoke, or set `expires_at` in the past locally, and confirm access ends.

## Expected outcome

All scenarios behave as in the spec's acceptance scenarios, and every ❌ in the [access matrix](./contracts/access-matrix.md) has a passing database test.

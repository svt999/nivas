# Implementation Plan: Apartment Onboarding and Access Management

**Branch**: `002-apartment-onboarding-access` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-apartment-onboarding-access/spec.md`, plus the stack direction supplied with `/speckit-plan`.

## Summary

The super admin creates apartments, assigns apartment admins, suspends and reactivates apartments, and sees four platform counts. Apartment admins create blocks and assign block admins, and can grant time-limited, logged support access to the super admin. Users sign in with an email magic link or Google; phone OTP is gated to paid apartments. Users in several apartments or blocks can switch scope.

Technical approach: extend the existing Expo + Supabase project from feature 001 (the foundation tables and RLS helpers already exist; this feature adds to them and does not recreate them).
- **Suspension** is enforced in the database: every RLS helper ignores memberships of suspended apartments, so a suspended user reads nothing at once. A post-sign-in gate shows the message and signs the user out ([R2](./research.md#r2-suspension-enforcement)).
- **Support access** is a row with an expiry. Expiry is evaluated at query time, so no scheduler is needed. Reads under a grant go through RPCs that write the log ([R4](./research.md#r4-support-access-and-logging)).
- **Super admin counts** come from one admin-only SECURITY DEFINER function. The super admin gets no table-level read on resident data ([R5](./research.md#r5-platform-overview-counts)).
- **Staff invitations** (apartment admin, block admin) reuse the claim-on-sign-in pattern from owner invitations ([R3](./research.md#r3-staff-invitations)).
- **Phone OTP** is off by default behind a send-SMS hook that checks the paid plan, because SMS providers are not free ([R6](./research.md#r6-phone-otp-behind-the-paid-plan)).

The wider stack (TanStack Query, React Hook Form + Zod, Paper MD3, Expo Linking, on-device PDF, Expo push, photo compression, tanker and billing functions) is adopted as project-wide conventions. Only the parts this feature touches are built here; the rest belong to later features ([R9](./research.md#r9-stack-items-for-later-features)).

## Technical Context

**Language/Version**: TypeScript 5.x (strict) on the current Expo SDK (React Native, React 19); SQL (PostgreSQL 15+ / Supabase); Deno TypeScript for Edge Functions

**Primary Dependencies**: Expo, Expo Router, React Native Paper (MD3, one primary colour, light and dark), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2, AsyncStorage

**Storage**: Supabase PostgreSQL with RLS on every table. Supabase Storage is not used in this feature.

**Testing**: pgTAP via `supabase test db` (RLS, suspension, support access, counts, cross-apartment and cross-block isolation); Jest with `jest-expo` (schemas, sign-in options, scope switcher); React Native Testing Library (apartment form, suspend dialog, block form, support grant screen, switcher); GitHub Actions CI.

**Target Platform**: Web (installable PWA, mobile browsers) first on Cloudflare Pages free plan; Android and iOS later from the same code with EAS free builds. No native-only features.

**Project Type**: Mobile and web app with a Backend-as-a-Service (single Expo project plus a `supabase/` folder)

**Performance Goals**: Suspension takes effect for data access immediately and for all users within 1 minute (SC-003); support access ends within 1 minute of expiry (SC-005); apartment creation takes under 3 minutes of user time (SC-001).

**Constraints**: Zero cost (Supabase Free, Cloudflare Pages free, GitHub Actions). No paid SMS provider by default. Service-role key only inside Edge Functions. No money data is added here.

**Scale/Scope**: Many apartments per project. Roughly 8 screens, 14 RPCs, 3 new tables and 2 Edge Functions in this feature.

All Technical Context unknowns are resolved in [research.md](./research.md). None remain.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo codebase; phone OTP is behind a flag so no paid SMS service is needed for the core product | ✅ | ✅ |
| II. Simplicity | Super admin: one form to create an apartment; one-tap suspend; switcher only for multi-membership users; hours presets ([screens](./contracts/screens.md)) | ✅ | ✅ |
| III. Tenancy model | Default block `Main` created with the apartment; four roles exactly; super admin stays in `platform_admins`, not in memberships | ✅ | ✅ |
| IV. DB-enforced access (NON-NEGOTIABLE) | RLS helpers extended with the active-apartment check; all writes via RPCs with role checks; pgTAP proves cross-apartment and cross-block denial ([access matrix](./contracts/access-matrix.md)) | ✅ | ✅ |
| V. Privacy-gated super admin | `has_support_access()` is time-bounded and checked in the database; reads go through logged RPCs; counts expose no rows ([R4](./research.md#r4-support-access-and-logging), [R5](./research.md#r5-platform-overview-counts)) | ✅ | ✅ |
| VI. Server-side money | No calculations here; conventions (totals, final-step rounding, paise) recorded for later features ([R9](./research.md#r9-stack-items-for-later-features)) | ✅ | ✅ |
| VII. Units and meters | Not touched; litres and paise conventions unchanged | ✅ | ✅ |
| VIII. Closed months, audit | New tables covered by the existing audit trigger; `support_access_log` is append-only; suspension and admin assignment are audited | ✅ | ✅ |
| IX. Tests (NON-NEGOTIABLE) | pgTAP for every denied case in the access matrix plus owner-write, owner-privacy and expiry; Jest and RNTL for key screens; money tests not applicable | ✅ | ✅ |

Gate result: **PASS**, with no violations to justify.

## Project Structure

### Documentation (this feature)

```text
specs/002-apartment-onboarding-access/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── database-api.md
│   ├── edge-functions.md
│   ├── access-matrix.md
│   └── screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
app/
├── _layout.tsx                          # existing; adds suspended gate
├── (auth)/sign-in.tsx                   # replaced: magic link, Google, phone (flagged)
└── (app)/
    ├── _layout.tsx                      # existing; scope switcher in header
    ├── admin/                           # super admin (platform) area
    │   ├── index.tsx                    # four counts + apartment list
    │   ├── apartments/new.tsx
    │   └── apartments/[apartmentId].tsx # admin assignment, suspend/reactivate
    ├── apartment/
    │   ├── blocks.tsx                   # list/create blocks, assign block admins
    │   └── support-access.tsx           # grant, revoke, log
    └── support/[apartmentId].tsx        # super admin read-only view under a grant

src/features/
├── platform/                            # api.ts, schemas.ts, components/
├── blocks/                              # api.ts, schemas.ts, components/
├── support/                             # api.ts, schemas.ts, components/
├── auth/                                # existing; sign-in options, gate
└── scope/                               # existing; extended for multiple apartments and roles

supabase/
├── migrations/
│   ├── 0011_apartment_lifecycle.sql     # create_apartment, Main block, suspend/reactivate, helper update
│   ├── 0012_staff_invitations.sql       # table, assign admins, claim
│   ├── 0013_blocks_admin.sql            # create/rename block, assign block admin
│   ├── 0014_support_access.sql          # grants, log, has_support_access, logged read RPC
│   ├── 0015_platform_overview.sql       # four-counts function, list_apartments, my_scopes
│   └── 0016_phone_plan_gate.sql         # phone_signin_allowed for the SMS hook
├── functions/
│   ├── send-staff-invite/
│   └── send-sms-hook/                   # disabled by default
└── tests/                               # 80_*.test.sql … 86_*.test.sql (pgTAP)

__tests__/features/{platform,blocks,support,auth,scope}/
```

**Structure Decision**: Keep the single Expo project and `supabase/` folder from feature 001. New feature folders under `src/features/` mirror the existing layout. Database changes are numbered migrations continuing from `0010`. Existing CI and keepalive workflows are reused and extended to run the new tests.

## Complexity Tracking

No constitution violations. One deliberate addition:

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Send-SMS auth hook Edge Function | Phone OTP must be refused for non-paid apartments before an SMS is sent (FR-014) | Hiding the button only would not stop a direct auth call |

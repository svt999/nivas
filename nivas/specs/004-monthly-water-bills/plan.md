# Implementation Plan: Monthly Meter Readings and Water Bills

**Branch**: `004-monthly-water-bills` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-monthly-water-bills/spec.md`, plus the stack direction supplied with `/speckit-plan`.

## Summary

The block admin opens the previous month, sees every active flat with its previous reading filled in, types the current readings, resolves lower readings (rollover or replacement), confirms any usage warning, optionally attaches a meter photo, and generates the month's bills. A bill is the block's fixed maintenance plus a water charge. The water charge is litres used × total tanker cost ÷ total litres delivered, rounded to the nearest rupee once, at the end. Regeneration after a tanker change shows which bills changed.

Technical approach: extend the Expo + Supabase project from features 001 to 003.
- **Readings and bills are written only by database functions.** `meter_readings` and `bills` have no write policies for app roles, so a client can never store a litres or money value the database did not compute ([R1](./research.md#r1-derived-values-are-never-client-writable)).
- **Calculations in PostgreSQL**: litres used (plain, rollover, replacement), usage warnings, and the water charge are functions on whole numbers. The charge divides totals taken from the existing `tanker_month_summary()` and rounds once ([R2](./research.md#r2-calculations-from-totals-rounded-once), [R3](./research.md#r3-rollover-replacement-and-previous-reading)).
- **Warnings use history in the database**: `save_meter_reading` returns "needs confirmation" with the reason, and saves only once the admin confirms ([R4](./research.md#r4-usage-warnings-and-confirmation)).
- **Bills and regeneration**: `generate_bills` upserts bills and returns each flat's status (new, changed, unchanged) with old and new amounts; a snapshot on each bill lets the app say when bills are out of date ([R5](./research.md#r5-generation-regeneration-and-change-reporting)).
- **Photos** go to a private Supabase Storage bucket after on-device compression; access follows the reading's access rules ([R6](./research.md#r6-meter-photos)).
- **Owners** read only their own flat's reading and bill; the **super admin** reads nothing directly and only through a logged support function ([R7](./research.md#r7-access-model)).

Payments, balances, UPI links, PDF statements and push notifications belong to later features and are not built here ([R9](./research.md#r9-stack-items-for-later-features)).

## Technical Context

**Language/Version**: TypeScript 5.x (strict) on the current Expo SDK (React Native, React 19); SQL (PostgreSQL 15+ / Supabase)

**Primary Dependencies**: Expo, Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2. New Expo-managed packages that also run on web: `expo-image-picker` (choose or capture a photo) and `expo-image-manipulator` (resize and compress before upload).

**Storage**: Supabase PostgreSQL with RLS on every table; Supabase Storage (private bucket `meter-photos`) for photos.

**Testing**: pgTAP via `supabase test db` (calculations, readings, bills, regeneration, access, storage policies); Jest with `jest-expo` (litres preview, schemas, photo path and compression settings); React Native Testing Library (reading row and dialogs, bill list); GitHub Actions CI.

**Target Platform**: Web (installable PWA, mobile browsers) first on Cloudflare Pages; Android and iOS later from the same code. The photo flow uses only Expo modules that work on web.

**Project Type**: Mobile and web app with a Backend-as-a-Service (single Expo project plus a `supabase/` folder)

**Performance Goals**: Readings list for 30 flats loads in under 2 s on 4G; saving one reading under 1 s; generating a block's bills under 3 s; a photo is under 300 KB after compression.

**Constraints**: Zero cost (Supabase Free: 500 MB database, 1 GB storage; Cloudflare Pages free; GitHub Actions). Money in whole paise, readings in whole litres, no floating-point money. Rounding once, at the end.

**Scale/Scope**: Up to about 200 flats per block; 12 billing months a year. 3 screens, 2 tables, 8 database functions and 1 storage bucket in this feature.

All Technical Context unknowns are resolved in [research.md](./research.md). None remain.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo codebase; two Expo-managed packages, both free; Storage stays inside the free 1 GB (about 150 KB per photo) | ✅ | ✅ |
| II. Simplicity | One list of all flats with the previous reading filled in; one field per flat; dialogs only when a decision is needed ([screens](./contracts/screens.md)) | ✅ | ✅ |
| III. Tenancy model | Every row carries apartment and block IDs; only the block admin writes; owners read only | ✅ | ✅ |
| IV. DB-enforced access (NON-NEGOTIABLE) | RLS on both tables and on the storage bucket; owners limited to their own flat in the database; pgTAP covers cross-apartment, cross-block, owner-write and owner-privacy cases ([access matrix](./contracts/access-matrix.md)) | ✅ | ✅ |
| V. Privacy-gated super admin | No table policy for the super admin; logged support function under an active grant ([R7](./research.md#r7-access-model)) | ✅ | ✅ |
| VI. Server-side money | Water charge, bill total and regeneration diff computed in PostgreSQL from totals, rounded once; the client only formats and previews litres ([R2](./research.md#r2-calculations-from-totals-rounded-once)) | ✅ | ✅ |
| VII. Units and meters | Readings stored as whole litres as typed; litres to KL only inside the database calculation; rollover limit from the meter's digits | ✅ | ✅ |
| VIII. Closed months, audit | The existing `month_is_closed()` guard applies to readings and bills; every change is audited with old and new values ([R8](./research.md#r8-closed-month-and-audit)) | ✅ | ✅ |
| IX. Tests (NON-NEGOTIABLE) | pgTAP: both worked examples (2,100 and 1,996 rupees), the 92500 to 07500 rollover, final-step rounding, litre-to-KL conversion, every denied case; Jest and RNTL for the key screens | ✅ | ✅ |

Gate result: **PASS**, with no violations to justify.

## Project Structure

### Documentation (this feature)

```text
specs/004-monthly-water-bills/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── database-api.md
│   ├── access-matrix.md
│   └── screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
app/(app)/blocks/[blockId]/billing/
├── index.tsx                         # month picker, all flats, readings entry, Generate
└── bills.tsx                         # generated bills, regenerate, changed list (owners: own bill)

src/features/billing/
├── api.ts                            # TanStack Query hooks and RPC wrappers
├── schemas.ts                        # Zod: reading, replacement, month
├── reading.ts                        # litres preview, previous-reading display helpers
├── photo.ts                          # pick, compress, upload, signed URL
└── components/
    ├── ReadingRow.tsx
    ├── LowerReadingDialog.tsx        # rolled over or replaced
    ├── WarningDialog.tsx             # confirm high or near-zero usage
    ├── PhotoButton.tsx
    ├── BillList.tsx
    └── ChangesSummary.tsx

src/features/tankers/month.ts         # reused: month helpers
src/lib/format.ts                     # reused: formatPaise, padReading, formatKl

supabase/migrations/
├── 0019_meter_readings.sql           # meter_readings, bills, RLS, guard triggers, audit
├── 0020_billing_functions.sql        # litres, warnings, save_meter_reading, generate_bills, status, support read
└── 0021_meter_photos.sql             # bucket, storage policies, set_reading_photo

supabase/tests/
├── 100_billing_calculations.test.sql
├── 101_meter_readings.test.sql
├── 102_bills.test.sql
├── 103_billing_access.test.sql
└── 104_meter_photos.test.sql

__tests__/features/billing/           # reading.ts, schemas, ReadingRow, dialogs, BillList
```

**Structure Decision**: Keep the single Expo project and `supabase/` folder. A new `src/features/billing/` folder mirrors the existing feature layout. Migrations continue after the 0018 used by feature 003.

## Complexity Tracking

No constitution violations. Two deliberate choices:

| Choice | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Readings and bills written only through SECURITY DEFINER functions with explicit role checks | Derived litres and money must not be client-writable (Principle VI) | Plain table policies like feature 003 would let an admin's client store any litres or amount |
| Two new Expo packages for photos | Camera or file picking plus compression are needed before upload (agreed project rule) | Uploading full-size photos would exhaust the 1 GB free storage |

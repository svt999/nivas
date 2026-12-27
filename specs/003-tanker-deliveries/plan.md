# Implementation Plan: Tanker Deliveries

**Branch**: `003-tanker-deliveries` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-tanker-deliveries/spec.md`, plus the stack direction supplied with `/speckit-plan`.

## Summary

The block admin records each tanker delivery as its own row (date, tanker count, rate, capacity, vendor, optional note). The app shows a date-ordered list for the selected month and a running summary: total tankers, total cost, total KL, average rate per tanker and cost per KL.

Technical approach: extend the Expo + Supabase project from features 001 and 002.
- **One row per delivery** in `tanker_deliveries`, carrying `apartment_id` and `block_id`. Money is whole paise and capacity is whole litres ([R1](./research.md#r1-storage-units-and-exactness)).
- **All calculations in PostgreSQL**: `tanker_month_summary()` sums `count * rate` and `count * capacity` exactly, then divides the totals, and rounds once at the end ([R2](./research.md#r2-calculations-from-totals-rounded-once)). The app only formats.
- **Writes through invoker RPCs** that validate the date against the selected month, convert rupees and KL to paise and litres, and rely on RLS for the role check. A trigger blocks any write to a closed month, so the rule holds even without the RPCs ([R4](./research.md#r4-closed-month-enforcement)).
- **Pre-fill** comes from one function that returns the block's last entry, or the block's effective defaults when there is none ([R3](./research.md#r3-pre-fill-rate-and-capacity)).
- **Audit** reuses the existing append-only trigger; a block-level history function shows deletes too ([R5](./research.md#r5-change-history)).
- **Super admin** has no direct read; a logged support function returns only the summary while a grant is active ([R6](./research.md#r6-super-admin-access)).

Stack choices from the request (Expo Router, Paper MD3, TanStack Query, React Hook Form + Zod, Supabase, PWA on Cloudflare Pages, free plans only) are already in the codebase and are reused. UPI, PDF, push notifications, photo compression and billing belong to later features and are not built here ([R8](./research.md#r8-stack-items-for-later-features)).

## Technical Context

**Language/Version**: TypeScript 5.x (strict) on the current Expo SDK (React Native, React 19); SQL (PostgreSQL 15+ / Supabase)

**Primary Dependencies**: Expo, Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2. No new packages.

**Storage**: Supabase PostgreSQL with RLS on every table. Supabase Storage is not used in this feature.

**Testing**: pgTAP via `supabase test db` (calculations, constraints, RLS, closed month, audit, isolation); Jest with `jest-expo` (schemas, formatting, month helpers); React Native Testing Library (delivery form, month screen); GitHub Actions CI.

**Target Platform**: Web (installable PWA, mobile browsers) first on Cloudflare Pages; Android and iOS later from the same code. No native-only features.

**Project Type**: Mobile and web app with a Backend-as-a-Service (single Expo project plus a `supabase/` folder)

**Performance Goals**: Month list and summary load in under 2 s on a 4G phone; summary refreshes within 2 s of a save (SC-004); a typical entry takes under 30 s (SC-001).

**Constraints**: Zero cost (Supabase Free, Cloudflare Pages free, GitHub Actions). No floating-point money anywhere. Rounding only once at the final step.

**Scale/Scope**: Tens of deliveries per block per month; many blocks. 3 screens, 5 database functions, 1 table in this feature.

All Technical Context unknowns are resolved in [research.md](./research.md). None remain.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo codebase; no new service or paid dependency | ✅ | ✅ |
| II. Simplicity | Form pre-filled so a typical entry needs only count and vendor; month list and summary on one screen; at most 3 steps ([screens](./contracts/screens.md)) | ✅ | ✅ |
| III. Tenancy model | Rows belong to one block; only block admin (and the apartment admin) write; owners read-only | ✅ | ✅ |
| IV. DB-enforced access (NON-NEGOTIABLE) | RLS select by block membership, write by block admin; composite FK keeps `apartment_id` and `block_id` consistent; pgTAP covers cross-apartment, cross-block and owner-write ([access matrix](./contracts/access-matrix.md)) | ✅ | ✅ |
| V. Privacy-gated super admin | No table policy for the super admin; reads only through a logged support function under an active grant ([R6](./research.md#r6-super-admin-access)) | ✅ | ✅ |
| VI. Server-side money | Totals, averages and cost per KL computed in PostgreSQL from totals; rounded once; client only formats ([R2](./research.md#r2-calculations-from-totals-rounded-once)) | ✅ | ✅ |
| VII. Units and meters | Capacity stored in litres, converted to KL only inside the summary function; no meter data touched | ✅ | ✅ |
| VIII. Closed months, audit | Trigger refuses writes to a closed month; audit trigger records old and new values; log is append-only ([R4](./research.md#r4-closed-month-enforcement), [R5](./research.md#r5-change-history)) | ✅ | ✅ |
| IX. Tests (NON-NEGOTIABLE) | pgTAP: the 23-tanker example, totals-based average versus mean of rates, final-step rounding, litre-to-KL conversion, closed month, all denied cases; Jest and RNTL for form and screen | ✅ | ✅ |

Gate result: **PASS**, with no violations to justify.

## Project Structure

### Documentation (this feature)

```text
specs/003-tanker-deliveries/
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
app/(app)/blocks/[blockId]/tankers/
├── index.tsx                         # month picker, summary, date-wise list
├── new.tsx                           # add delivery
└── [deliveryId].tsx                  # edit, delete, history

src/features/tankers/
├── api.ts                            # queries and mutations (TanStack Query)
├── schemas.ts                        # Zod form schema
├── month.ts                          # month start/end helpers, in-month check
└── components/
    ├── DeliveryForm.tsx
    ├── DeliveryListItem.tsx
    ├── MonthPicker.tsx
    └── MonthSummary.tsx

src/lib/format.ts                     # existing formatPaise/formatKl; adds average formatting

supabase/migrations/
├── 0017_tanker_deliveries.sql        # table, RLS, closed-month trigger, audit, month_is_closed()
└── 0018_tanker_functions.sql         # add/update/delete RPCs, prefill, summary, history, support read

supabase/tests/
├── 90_tanker_calculations.test.sql
├── 91_tanker_rpcs.test.sql
└── 92_tanker_access.test.sql

__tests__/features/tankers/           # schemas, month helpers, DeliveryForm, MonthScreen
```

**Structure Decision**: Keep the single Expo project and `supabase/` folder. A new `src/features/tankers/` folder mirrors the existing feature layout. Migrations continue after the 0016 reserved by feature 002.

## Complexity Tracking

No constitution violations and no additions beyond the structure above.

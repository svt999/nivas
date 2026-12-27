# Implementation Plan: Flats and Settings

**Branch**: `001-flats-and-settings` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-flats-and-settings/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Admins add flats (flat number, owner name, email, mobile, meter digits, starting reading) to a block and invite owners by email. Owners join by signing in with the invited email. Apartment admins set default settings (fixed maintenance ₹1,000, tanker capacity 10 KL, tanker rate, meter digits 5, billing day 1), and each block can override any of them individually.

Technical approach: an Expo (React Native + TypeScript) app, released on the web first, on top of Supabase. Settings inheritance is a nullable-override table plus an `effective_block_settings` view. Owner contacts sit in a separate admin-only table so other owners can never read them. Writes go through invoker RPCs that keep RLS in force. A small Edge Function sends invitations using the service-role key. Every change is captured by an append-only audit trigger. Because Feature 1 is not built yet, this feature ships a minimal tenancy foundation (apartments, blocks, memberships, RLS helpers) that Feature 1 will extend ([research R1](./research.md#r1-foundation-tables-before-feature-1-exists)).

## Technical Context

**Language/Version**: TypeScript 5.x (strict) on the current Expo SDK (React Native, React 19); SQL (PostgreSQL 15+ / Supabase); Deno TypeScript for Edge Functions

**Primary Dependencies**: Expo, Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2, @react-native-async-storage/async-storage. Later features add Expo Linking (UPI), on-device PDF and Expo Notifications; none are needed here.

**Storage**: Supabase PostgreSQL with RLS on every table. Supabase Storage is not used in this feature.

**Testing**: pgTAP via `supabase test db` (RLS, constraints, RPCs); Jest with `jest-expo` (schemas, formatters); React Native Testing Library (flat form, flat list, settings screen); GitHub Actions CI.

**Target Platform**: Web (installable PWA, mobile browsers) first, deployed to Cloudflare Pages; Android and iOS later from the same code via Expo EAS free builds.

**Project Type**: Mobile and web app with a Backend-as-a-Service (single Expo project plus a `supabase/` folder)

**Performance Goals**: Flat list and settings load in under 2 s on a 4G phone; saving a flat takes under 1 s (SC-001: one flat in under 1 minute of user time).

**Constraints**: Zero cost: Supabase Free (500 MB DB), free SMTP (about 300 emails/day, [R10](./research.md#r10-email-delivery-on-the-free-plan)), Cloudflare Pages free. No native-only APIs. Service-role key only in the Edge Function. Money handled as paise integers with no client-side arithmetic ([R6](./research.md#r6-rupee-input-without-client-side-arithmetic)).

**Scale/Scope**: Up to 30 flats per apartment on the free plan and about 200 per block on paid; many apartments per project. 5 screens and 1 Edge Function in this feature.

All Technical Context unknowns are resolved in [research.md](./research.md). None remain.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | One Expo codebase; Supabase Free, Edge Functions free tier, free SMTP, Cloudflare Pages free, GitHub Actions free | ✅ | ✅ |
| II. Simplicity | Add flat on one screen ("Save & invite"); settings show inherited/overridden chips; at most 3 steps per task ([screens](./contracts/screens.md)) | ✅ | ✅ |
| III. Tenancy model | Apartment → block → flat; default block `Main`; four roles exactly; owners read-only | ✅ | ✅ |
| IV. DB-enforced access (NON-NEGOTIABLE) | RLS on every table via helper functions ([R3](./research.md#r3-rls-helper-functions)); contacts in an admin-only table ([R8](./research.md#r8-owner-contact-privacy-fr-004)); RPCs are SECURITY INVOKER | ✅ | ✅ |
| V. Privacy-gated super admin | Super admin has no access to any data in this feature; logged, support-access-only reads arrive in Feature 1 ([R17](./research.md#r17-super-admin-access), revised after analysis finding D1) | ✅ | ✅ |
| VI. Server-side money | Rupee strings → `numeric` → paise in the DB; client only formats ([R5](./research.md#r5-money-capacity-and-meter-storage), [R6](./research.md#r6-rupee-input-without-client-side-arithmetic)). No calculations in this feature. | ✅ | ✅ |
| VII. Units and meters | Readings stored as integer litres exactly as read; capacity stored in litres, shown in KL | ✅ | ✅ |
| VIII. Closed months, audit | Settings never rewrite past data ([R15](./research.md#r15-settings-changes-never-touch-closed-months-fr-024)); append-only `audit_log` filled by triggers ([R16](./research.md#r16-audit-trail-fr-029)) | ✅ | ✅ |
| IX. Tests (NON-NEGOTIABLE) | pgTAP suite covers every ❌ in the [access matrix](./contracts/access-matrix.md), including cross-apartment, cross-block, owner-write and owner-privacy cases; Jest for parsing and formatting. No money calculations exist yet; R6 conversion is tested. | ✅ | ✅ |

Gate result: **PASS**, with no violations to justify.

## Project Structure

### Documentation (this feature)

```text
specs/001-flats-and-settings/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── database-api.md
│   ├── edge-function-send-owner-invite.md
│   ├── access-matrix.md
│   └── screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
app/                                  # Expo Router routes
├── _layout.tsx                       # Paper theme (light/dark), QueryClient, auth gate
├── (auth)/sign-in.tsx                # temporary placeholder: magic link + Google (Feature 1 replaces)
└── (app)/
    ├── _layout.tsx                   # claims invitations after sign-in, block context
    ├── apartment/settings.tsx
    └── blocks/[blockId]/
        ├── settings.tsx
        └── flats/
            ├── index.tsx
            ├── new.tsx
            └── [flatId].tsx

src/
├── lib/
│   ├── supabase.ts                   # client (anon key, AsyncStorage session)
│   ├── errors.ts                     # DB error code → plain message
│   └── format.ts                     # paise → ₹ display, padded meter reading
├── theme/                            # MD3 theme, one primary colour
├── features/
│   ├── flats/                        # api.ts (queries/mutations), schemas.ts (Zod), components/
│   ├── invitations/                  # api.ts (invoke edge function, claim RPC)
│   ├── settings/                     # api.ts, schemas.ts, components/
│   ├── scope/                        # memberships, selected apartment/block, ScopeProvider
│   └── audit/                        # audit history list
└── components/                       # shared big-button, form-field, status-chip, scope switcher

__tests__/                            # Jest unit + RNTL component tests (mirrors src/)

supabase/
├── config.toml
├── migrations/
│   ├── 0001_foundation.sql           # apartments, blocks, memberships, platform_admins, helpers
│   ├── 0002_audit.sql                # audit_log + generic trigger
│   ├── 0003_settings.sql             # apartment_settings, block_settings, effective view (read)
│   ├── 0004_flats.sql                # flats, contacts, meters, flat RPCs (US1)
│   ├── 0005_invitations.sql          # invitations, claim, owner replacement (US2)
│   ├── 0006_apartment_settings_write.sql  # (US3)
│   ├── 0007_block_settings_write.sql      # (US4)
│   ├── 0008_meters.sql               # meter lock, update_flat_meter (US5)
│   ├── 0009_block_admin_handover.sql # handover (US6)
│   └── 0010_audit_history.sql        # audit_history() with actor email for admins (T078)
├── functions/send-owner-invite/      # index.ts (entry), handler.ts (tested in __tests__/functions/)
├── templates/                        # invite.html, magic_link.html
├── tests/                            # pgTAP *.test.sql (access matrix, constraints, RPCs)
└── seed.sql

scripts/generate-sw.js                # app-shell service worker after web export
docs/deploy.md                        # hosted setup and Cloudflare Pages deploy

public/                               # manifest.json, icons, _redirects (Cloudflare SPA fallback)
.github/workflows/
├── ci.yml                            # supabase start → test db → jest → expo export web
└── keepalive.yml                     # daily ping to the hosted Supabase project
```

**Structure Decision**: A single Expo project at the repo root, with routes in `app/` and feature code in `src/features/*`. The backend is only the `supabase/` folder (migrations, one Edge Function, pgTAP tests). There is no separate API server: Supabase plus RLS is the backend, which keeps the stack free and simple (Principles I, II).

## Complexity Tracking

No constitution violations. Two deliberate additions:

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Edge Function `send-owner-invite` | Sending auth invitations needs the service-role key, which must not reach clients | Client-side magic link can't check admin rights first or tell new users from existing ones |
| Foundation migration in this feature | Feature 1 isn't built yet; RLS tests need real tenancy tables | Mocks would break Principle IX (tests must run against real policies) |

## Follow-ups for later features

These commitments come from this plan and must appear in later specs or plans:

- **Feature 1**: create `support_access` and super-admin reads only through `SECURITY DEFINER` lookup functions that log every call (research R17); replace the placeholder sign-in screen; appoint the first block admin (respecting the one-admin-per-block index).
- **Features 3 and 4**: copy the settings values they use (tanker rate and capacity, fixed maintenance, billing day) into each tanker entry and bill when it's created, so later settings changes never alter past or closed months (FR-024, research R15).
- **Feature 4**: set `meters.locked_at` on a flat's first reading and own meter replacement (research R14).

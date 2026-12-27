# Implementation Plan: Owner View and Monthly Statement

**Branch**: `009-owner-view-statement` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-owner-view-statement/spec.md`

## Summary

Read-only owner screens for the selected block: a home card with the latest bill, due, status and Pay via UPI; every flat's bill for a month without names or contacts; the block's month accounts (collected, spent, tanker entries and figures, expenses, AMC status, balance); the owner's own payment history; and a monthly statement PDF made on the device (paid plan).

Approach: four SECURITY DEFINER read functions that check block membership / flat ownership and return only the allowed columns (`owner_block_bills`, `owner_block_accounts`, `my_payment_history`, `my_statement`). Accounts reuse feature 008's `month_summary_any`, dropping the unpaid-flats list, pending and adjustment reasons. Tanker entries, expenses (with receipts) and AMC status reuse existing member-readable sources. Owner home reuses feature 007's `my_bill_payments` and `BillPaymentCard`. The PDF is generated in the browser with jsPDF from one statement data object (research R4).

## Technical Context

**Language/Version**: TypeScript 5 (strict), SQL / PL/pgSQL (PostgreSQL 15 on Supabase)

**Primary Dependencies**: Expo SDK 58, Expo Router, React Native Paper (MD3), TanStack Query v5, supabase-js. New: `jspdf` (MIT) for the web PDF; `expo-print` for the later native path (with `expo-sharing`, already installed).

**Storage**: Supabase PostgreSQL; no new tables. No new Storage buckets (receipts bucket from 006 already allows block members).

**Testing**: pgTAP, Jest + React Native Testing Library.

**Target Platform**: Web first (PWA in mobile browsers); Android/iOS later.

**Project Type**: Mobile + web app (single Expo project) with Supabase backend.

**Performance Goals**: Each owner screen is one or two RPC calls; PDF generated in < 5 s on a mid-range phone browser.

**Constraints**: Free plans only; owners strictly read-only; no other owner's name, phone or email leaves the database through this feature's functions; nothing native-only.

**Scale/Scope**: ~100 flats per block; 2 migrations; 4 owner screens changed/added; 1 PDF.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Single codebase, zero cost | Same Expo code; jsPDF runs in the browser; no server. | ✅ |
| II. Simplicity | Owner home shows what is owed and Pay in one card; plain labels; month picker. | ✅ |
| III. Tenancy | Everything keyed by the selected block; no new tables. | ✅ |
| IV. Database-enforced access | Functions check `is_block_member` / `is_flat_owner` in the database; owners have no write paths. | ✅ |
| V. Privacy-gated super admin | No super admin access added. | ✅ |
| VI. Server-side money | All figures from SQL in paise/litres; client formats only; PDF uses the same values. | ✅ |
| VII. Units | Litres shown with KL. | ✅ |
| VIII. Closed months | Closed months show the saved snapshot (via `month_summary_any`). | ✅ |
| IX. Test-backed | pgTAP for owner privacy (no names/phones/emails), cross-block/apartment, read-only; Jest for statement data, PDF builder, owner home. | ✅ |
| X. Design system | Shared components and tokens. | ✅ |

Post-design re-check: all ✅. Note: `flats.owner_name` remains readable by block members through the table itself (feature 001 policy); this feature's functions never return it. See Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/009-owner-view-statement/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── database-api.md
│   ├── access-matrix.md
│   └── screens.md
└── tasks.md
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0038_owner_views.sql        # owner_block_bills, owner_block_accounts, my_payment_history
└── 0039_owner_statement.sql    # my_statement (one flat + month, incl. can_download)
supabase/tests/
├── 140_owner_views.test.sql
├── 141_owner_privacy_access.test.sql
└── 142_owner_statement.test.sql

src/features/owner/
├── api.ts                      # hooks for the four functions
├── statement.ts                # statement data → text lines (pure, tested)
├── pdf.ts                      # jsPDF builder + browser download/share; native via expo-print
└── components/
    ├── OwnerBillsList.tsx      # every flat's bill
    ├── BlockAccounts.tsx       # collected, spent, balance, tankers, expenses, AMC
    ├── TankerEntriesCard.tsx
    └── PaymentHistoryList.tsx

src/features/home/OwnerHome.tsx           # uses my_bill_payments + BillPaymentCard
app/(app)/blocks/[blockId]/billing/bills.tsx   # owner branch: every flat's bills + statement button
app/(app)/blocks/[blockId]/block.tsx           # owner block accounts by month
app/(app)/blocks/[blockId]/pay/history.tsx     # my payments

__tests__/features/owner/…
```

**Structure Decision**: Single Expo project; new folder `src/features/owner`. Existing owner tabs (Bills, Block) gain the new content; no new tabs.

## Complexity Tracking

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| `flats.owner_name` stays member-readable at table level | Feature 001 screens and policies read it; changing column grants risks breaking admin screens | Revoking column access is a separate change; can be done later if the user wants names hidden everywhere (spec only requires this feature's data sources). |
| Two PDF renderers (jsPDF on web, expo-print on native) | Web-first release needs a real downloadable file; expo-print on web only opens the print dialog | One renderer would either fail on web or add DOM polyfills on native. The statement content is shared (`statement.ts`), so only layout code is duplicated. |
| Hosting: Cloudflare Pages vs `vercel.json` (carried) | Not affected | Decide separately. |

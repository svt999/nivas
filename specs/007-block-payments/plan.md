# Implementation Plan: Block Payment Details and Payments

**Branch**: `007-block-payments` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-block-payments/spec.md`, plus the stack direction supplied with `/speckit-plan`.

## Summary

The block admin saves where owners should pay (bank details, UPI ID, QR). Owners pay with a pre-filled UPI link, report it with the UPI reference, and the admin verifies or rejects it against the bank statement, or records cash. Payment-detail changes are audited and shown to every owner.

Technical approach, extending features 001–006:
- **Payments attach to bills** from feature 004, whose ids stay stable when bills are regenerated ([R1](./research.md#r1-payments-attach-to-bills-bill-ids-are-stable)).
- **Status and amount due are computed in SQL** from verified payments in paise; the client only formats ([R2](./research.md#r2-status-derived-on-the-server-money-in-paise)).
- **All payment writes go through SECURITY DEFINER functions** with explicit role checks; owners read only their own flats' payments ([R3](./research.md#r3-all-payment-writes-through-security-definer-functions)).
- **Duplicate references and double submissions are blocked by partial unique indexes** ([R4](./research.md#r4-uniqueness-and-one-at-a-time-rules-in-the-database)); closed months by a trigger ([R5](./research.md#r5-undo-and-closed-months)).
- **Payment details are one audited row per block**; an unseen-change notice per owner replaces push until feature 009 ([R6](./research.md#r6-payment-details-one-row-per-block-audited-owners-notified)).
- **UPI via `upi://pay` opened with Expo Linking**, QR and bank details always shown as the web fallback ([R7](./research.md#r7-upi-deep-link-web-first)).
- **Photos compressed on the device** with shared helpers; QR and screenshots in two private buckets ([R8](./research.md#r8-photos-shared-compression-two-private-buckets)).

## Technical Context

**Language/Version**: TypeScript (strict), Expo SDK 58 (React Native 0.88, React 19); SQL (PostgreSQL / Supabase)

**Primary Dependencies**: Expo Router, React Native Paper (MD3), TanStack Query v5, React Hook Form + Zod, @supabase/supabase-js v2, expo-linking (already installed), expo-image-picker and expo-image-manipulator (added in 006). No new packages.

**Storage**: Supabase PostgreSQL with RLS; Supabase Storage buckets `payment-qr` and `payment-screenshots` (private).

**Testing**: pgTAP (`supabase test db`) for status and due calculations, validation, uniqueness, closed months, audit, notices and every access-matrix cell; Jest + RNTL for the UPI link builder, schemas and key screens.

**Target Platform**: Web PWA first (Cloudflare Pages per the stack direction; see Complexity Tracking for the repo's current `vercel.json`), Android/iOS later from the same code.

**Project Type**: Mobile + web app on a Backend-as-a-Service.

**Performance Goals**: Pay screen and Verify list load < 2 s on 4G; verify or reject in < 30 s (SC-003); owner report in < 2 min (SC-001).

**Constraints**: Zero cost (no payment gateway); integer paise; manual verification; no native-only APIs.

**Scale/Scope**: Up to ~200 flats per block, 1–3 payments per bill; 4 screens + 3 dialogs; 3 tables, 2 buckets, ~14 functions.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo app; UPI deep link and QR instead of a paid gateway; free Storage | ✅ | ✅ |
| II. Simplicity | Owner pays in 3 steps; amount and note pre-filled; admin verifies in 2 taps | ✅ | ✅ |
| III. Tenancy | All rows carry apartment_id and block_id; only admins change details and verify; owners submit only for their own flats | ✅ | ✅ |
| IV. DB-enforced access | RLS + definer functions with explicit checks; owners see only own-flat payments; no phone/email exposed; pgTAP per [access matrix](./contracts/access-matrix.md) | ✅ | ✅ |
| V. Super admin | No policies for the super admin; collections total only via a logged grant-gated function | ✅ | ✅ |
| VI. Server-side money | Due, verified sum, status and UPI amount text computed in SQL from paise | ✅ | ✅ |
| VII. Units/meters | Not touched | ✅ | ✅ |
| VIII. Closed months, audit | Trigger on payment month; audit triggers on details and payments; undo instead of delete | ✅ | ✅ |
| IX. Tests | pgTAP for calculations, uniqueness, closed month, all access cells including other-flat owner; Jest/RNTL for screens | ✅ | ✅ |
| X. UI design system | Theme tokens and shared components only; status chips with text | ✅ | ✅ |

Gate result: **PASS**.

## Project Structure

### Documentation (this feature)

```text
specs/007-block-payments/
├── plan.md  research.md  data-model.md  quickstart.md
├── contracts/ (database-api.md, access-matrix.md, screens.md)
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
app/(app)/blocks/[blockId]/
├── payment-details.tsx           # admin form (owners read-only)
├── pay/index.tsx                 # owner: amount due, Pay via UPI, QR, bank details, history, notice
├── pay/report.tsx                # owner: "I have paid"
└── payments.tsx                  # admin: waiting list + month overview, cash, undo
app/(app)/settings.tsx            # existing: add "Payment details" link

src/lib/photos.ts                 # shared pick / shrink / upload (moved from expenses/receipts.ts)
src/features/payments/
├── api.ts  schemas.ts  upi.ts (link + note builder)
└── components/PaymentDetailsForm.tsx  PaymentDetailsCard.tsx  BillPaymentCard.tsx
               ReportPaymentForm.tsx  WaitingPaymentItem.tsx  ReasonDialog.tsx  CashDialog.tsx
               PaymentStatusChip.tsx  DetailsChangedNotice.tsx
src/components/navigation.ts      # Pay and Verify tiles go live
src/lib/errors.ts                 # new codes

supabase/migrations/
├── 0029_payment_details.sql      # table, acks, RLS, audit, save/notice/ack/history fns, qr bucket
├── 0030_payments.sql             # table, indexes, guard, RLS, submit/verify/reject/undo/cash fns
└── 0031_payment_views.sql        # my_bill_payments, block_payment_overview, waiting_payments, collections, screenshots bucket

supabase/tests/ 120_payment_details, 121_payments_rpcs, 122_payments_access, 123_payment_storage
__tests__/features/payments/
```

**Structure Decision**: Same single Expo project and `supabase/` folder; a new `src/features/payments/` mirrors existing features. Photo helpers move to `src/lib/photos.ts` because three features now share them.

## Complexity Tracking

| Item | Why | Note |
|---|---|---|
| Hosting: stack says Cloudflare Pages; repo has `vercel.json` | Project-level decision outside this feature | No code in this feature depends on the host. Decide separately; both are free and serve the same static export. |
| SECURITY DEFINER write functions for payments | Owners must create rows only in `waiting` for their own flat | Covered by explicit checks and pgTAP; same pattern as feature 004 bills. |

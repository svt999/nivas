# Implementation Plan: Hybrid UI Restyle

**Branch**: `005-hybrid-ui-restyle` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-hybrid-ui-restyle/spec.md`, the design in [docs/ui/hybrid-prototype.html](../../docs/ui/hybrid-prototype.html) (read before planning), and the stack direction supplied with `/speckit-plan`.

## Summary

Restyle every existing screen to the hybrid prototype without touching business rules, calculations, data, permissions or messages. The work is front-end only: one shared theme, a set of reusable components, an app shell with a top bar and role-based bottom navigation, new owner and admin Home screens, and a migration of each existing screen onto the shared pieces.

Technical approach: reuse the Expo + React Native Paper (MD3) project from features 001 to 004.
- **One theme file** holds the prototype's colours (light and dark), spacing, radii and type sizes, and extends the Paper theme. Screens read tokens through `useAppTheme()` and build styles with `useStyles()`; they never use literals ([R1](./research.md#r1-design-tokens-from-the-prototype), [R3](./research.md#r3-theme-architecture)).
- **Reusable components**: `AppTopBar`, `SummaryCard`, `QuickActionTiles`, `DetailCard` with `IconRow`, `StatusChip`, `PrimaryButton`, `OutlinedButton`, `BottomNav`, plus `ScreenContainer` (centred, max width) and `ComingSoon` ([R4](./research.md#r4-components-and-migration-of-existing-ones)).
- **App shell**: `app/(app)/_layout.tsx` renders the top bar, the routed screen and the bottom navigation for the current role, and hides the bar while the keyboard is open ([R5](./research.md#r5-app-shell-and-navigation)).
- **Home screens** show a greeting, a blue summary card, four tiles and detail cards from data that already exists; no database change ([R6](./research.md#r6-home-screens-use-existing-data-only)).
- **Indian format** for amounts and litres comes from small additions to `src/lib/format.ts` ([R7](./research.md#r7-indian-number-format)).
- **Enforcement**: a unit test checks the theme's contrast and sizes, and an ESLint rule fails on hard-coded colours, spacing and font sizes outside the theme ([R8](./research.md#r8-enforcement-of-principle-x)).
- **Safe migration**: layers land in order (theme, components, shell, homes, screens, lint rule), and existing testIDs, labels and texts are kept so the current tests keep passing ([R9](./research.md#r9-migration-order-and-keeping-tests-green)).

Contrast follows the prototype's colour pairs, as you decided ([R2](./research.md#r2-contrast-follows-the-prototype-decision-made)); constitution v1.1.1 records this.

## Technical Context

**Language/Version**: TypeScript 5.x (strict) on the current Expo SDK (React Native, React 19); no SQL changes

**Primary Dependencies**: Expo, Expo Router, React Native Paper (MD3), `@expo/vector-icons` (already installed, used by Paper), TanStack Query v5, React Hook Form + Zod, `@supabase/supabase-js` v2. No new packages.

**Storage**: No change. No migrations, tables, policies or functions are added or modified.

**Testing**: Jest with `jest-expo` and React Native Testing Library. New: theme contrast and size test, format tests for Indian grouping, component tests for each shared component, Home screen tests, navigation tests per role. All existing tests must pass unchanged in meaning (FR-016).

**Target Platform**: Web (installable PWA, mobile browsers) first on Cloudflare Pages; Android and iOS later from the same code. Only cross-platform APIs are used.

**Project Type**: Mobile and web app (single Expo project); this feature touches `app/`, `src/components/`, `src/theme/`, `src/features/*` UI files and `src/lib/format.ts` only.

**Performance Goals**: No extra network calls on existing screens; Home loads in under 2 s on 4G; theme switch without reload.

**Constraints**: Zero cost. Minimums from constitution Principle X: body 16 px, secondary 14 px, tap targets 48 px, contrast 4.5:1 (7:1 body and amounts). Layout 360 to 400 px first, centred column of about 640 px above that.

**Scale/Scope**: About 14 existing screens plus 4 new ones (Home, Block, Profile, Settings hub), 10 shared components, 1 theme.

All Technical Context unknowns are resolved in [research.md](./research.md). One decision is flagged in R2.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Pre | Post |
|---|---|---|---|
| I. Single codebase, zero cost | Same Expo codebase, no new dependency or service | ✅ | ✅ |
| II. Simplicity | Role tabs, four tiles and one summary card per main screen; common tasks stay within three taps (Bills in one tap from Home) | ✅ | ✅ |
| III. Tenancy model | Navigation follows the current scope and role; no role or scope change | ✅ | ✅ |
| IV. DB-enforced access (NON-NEGOTIABLE) | No data or policy change; Home reads only through existing RLS-protected queries; hidden controls are cosmetic as before | ✅ | ✅ |
| V. Privacy-gated super admin | Unchanged; the super admin sees only the restyled Add apartment screen | ✅ | ✅ |
| VI. Server-side money | The client only formats; no calculation added ([R6](./research.md#r6-home-screens-use-existing-data-only), [R7](./research.md#r7-indian-number-format)) | ✅ | ✅ |
| VII. Units and meters | Litres and KL shown with Indian grouping; stored values untouched | ✅ | ✅ |
| VIII. Closed months, audit | Unchanged | ✅ | ✅ |
| IX. Tests (NON-NEGOTIABLE) | All existing tests (including database tests) stay green; new component, format and theme tests added | ✅ | ✅ |
| X. Consistent, accessible UI | One theme file, shared components, lint rule and theme test; contrast follows the prototype's pairs (constitution v1.1.1); sizes keep the 16, 14 and 48 px minimums ([R2](./research.md#r2-contrast-follows-the-prototype-decision-made)) | ✅ | ✅ |

Gate result: **PASS**. The earlier conflict (white on `#0B5CFF` is 5.27:1) is resolved by your decision to follow the prototype's colour contrast, recorded in Principle X.

## Project Structure

### Documentation (this feature)

```text
specs/005-hybrid-ui-restyle/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── design-tokens.md
│   ├── components.md
│   └── screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
src/theme/
├── index.ts                 # exports lightTheme, darkTheme (Paper MD3 + tokens), TAP_TARGET
├── tokens.ts                # the only place with literal colours, spacing, radii, type sizes
├── useAppTheme.ts           # typed hook returning the Paper theme with tokens
├── useStyles.ts             # memoised StyleSheet factory keyed by the theme
└── contrast.ts              # contrast-ratio helper used by the theme test

src/components/
├── AppTopBar.tsx            # navy bar: apartment, block, flat, month; back; scope switch
├── SummaryCard.tsx          # blue card, key amount, caption, optional chip
├── QuickActionTiles.tsx     # four tiles with icon and label
├── DetailCard.tsx           # white card; IconRow with icon, label, right-aligned amount
├── IconRow.tsx
├── StatusChip.tsx           # existing file, retheme; green, red, amber with text label
├── PrimaryButton.tsx        # full width, 12 px radius, at least 48 px
├── OutlinedButton.tsx
├── BigButton.tsx            # kept as a thin wrapper so existing imports and tests still work
├── BottomNav.tsx            # icon and label tabs per role
├── ScreenContainer.tsx      # centred column, max width, page background
├── ComingSoon.tsx
├── FormField.tsx, CenteredMessage.tsx, DialogButton.tsx, ScopeSwitcher.tsx   # existing, retheme
└── navigation.ts            # tab sets and active-tab matching per role

app/
├── _layout.tsx              # theme provider (light, dark by device)
├── (auth)/sign-in.tsx       # restyled
└── (app)/
    ├── _layout.tsx          # shell: AppTopBar, screen, BottomNav, keyboard handling
    ├── index.tsx            # role Home (owner or admin) with greeting
    ├── profile.tsx          # new: name, email, role, scope switch, sign out
    ├── settings.tsx         # new: admin hub linking apartment and block settings
    ├── coming-soon.tsx      # new: shared placeholder
    ├── admin/apartments/new.tsx, apartment/settings.tsx   # restyled
    └── blocks/[blockId]/
        ├── block.tsx        # new: owner Block tab (read-only tanker summary)
        ├── settings.tsx, flats/*, tankers/*, billing/*     # restyled

src/features/home/           # owner and admin Home hooks and components (greeting, summaries)
src/lib/format.ts            # adds Indian-grouped litres and KL helpers
eslint.config.js             # adds the hard-coded-value rule
public/manifest.json, app.json   # theme_color navy
__tests__/                   # theme, format, components, home, navigation; existing tests kept
```

**Structure Decision**: Keep the single Expo project and the existing feature folders. Shared visual building blocks live in `src/components/`, all literal design values live in `src/theme/tokens.ts`, and screens consume both. No `supabase/` change.

## Complexity Tracking

| Item | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| ESLint rule against hard-coded values | Principle X requires an automated check | A review-only rule would not catch regressions |
| `BigButton` kept as a thin wrapper | Existing imports and tests keep working during the migration | A big-bang rename would touch every test and screen at once |
| Prototype colour pairs accepted as designed | You asked for the prototype's colour contrast | Darkening or lightening pairs would drift from the prototype |

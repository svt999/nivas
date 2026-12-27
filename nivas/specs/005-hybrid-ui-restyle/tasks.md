# Tasks: Hybrid UI Restyle

**Input**: Design documents in `/specs/005-hybrid-ui-restyle/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md) and `docs/ui/hybrid-prototype.html`

**Prerequisites**: Features 001 to 004 in place; constitution v1.1.1 (Principle X). No database work in this feature.

**Tests**: Required by constitution Principles IX and X (all existing tests must keep passing; new theme, format, component, home and navigation tests are added).

**Organization**: Grouped by user story. Client-side structures are cited from [data-model.md](./data-model.md) (`Entity.field`) and are not restated. Existing testIDs, accessibility labels and visible strings are preserved on every migrated component and screen; a test is edited only for layout or wording, never for a rule, amount or access assertion.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story the task belongs to

## Phase 1: Setup

- [ ] T001 Run the full existing suite and record the baseline (`npm test`, `npm run lint`, `npm run typecheck`) so regressions are visible; note the counts in `specs/005-hybrid-ui-restyle/checklists/baseline.md`
- [X] T002 [P] Create folders `src/features/home/`, `__tests__/theme/`, `__tests__/components/`, `__tests__/features/home/`
- [X] T003 [P] Confirm `@expo/vector-icons` (MaterialCommunityIcons) renders in the Jest setup (`jest.setup.ts`) and on web; add a mock only if a test needs it

---

## Phase 2: Foundational (blocks all user stories)

- [X] T004 Create `src/theme/tokens.ts`: the only file with literal colours, spacing, radii, type sizes, touch and layout values, exactly as listed in [contracts/design-tokens.md](./contracts/design-tokens.md) and data-model.md `Theme.colours`, `Theme.spacing`, `Theme.radii`, `Theme.type`, `Theme.touch`, `Theme.layout` (light and dark colour sets; sizes with the raised minimums body 16, secondary 14, touch 48, max width 640)
- [X] T005 Rewrite `src/theme/index.ts` to build `lightTheme` and `darkTheme` from `MD3LightTheme` and `MD3DarkTheme`, mapping primary, onPrimary, background, surface, onSurface, outline, error and containers to the tokens and adding a typed `tokens` object (Paper `MD3Theme` extension, research R3); keep the exports `lightTheme`, `darkTheme` and `TAP_TARGET` that existing code and tests import
- [X] T006 [P] Create `src/theme/useAppTheme.ts` (typed hook returning the Paper theme with tokens) and `src/theme/useStyles.ts` (memoised `StyleSheet.create(factory(theme))` per theme)
- [X] T007 [P] Create `src/theme/contrast.ts` (WCAG relative luminance and contrast ratio helper)
- [X] T008 Theme test `__tests__/theme/theme.test.ts`: asserts the minimum sizes (body 16, secondary 14, touch 48) and that each prototype colour pair keeps at least its measured ratio in both themes (white on primary 5.27:1, caption on primary about 3.96:1, muted on background about 4.9:1, text on background about 14:1, chip pairs 4.7:1 and above), per research R2 and constitution v1.1.1; new pairs must meet 4.5:1 and, for normal-size body text and amounts, 7:1
- [X] T009 Update `app/_layout.tsx` to keep choosing `lightTheme` or `darkTheme` by device setting using the rewritten theme; confirm `__tests__/testUtils.tsx` still renders with `lightTheme`

**Checkpoint**: tokens, theme and hooks exist; the app still looks and behaves as before.

---

## Phase 3: User Story 1 - One consistent look across the app (P1) MVP

**Goal**: Reusable components that carry the hybrid look, used through one shared theme in light and dark.

**Independent Test**: Render each component in light and dark; change `primary` in `tokens.ts` and confirm every component follows.

### Tests

- [X] T010 [P] [US1] `__tests__/components/SummaryCard.test.tsx` and `QuickActionTiles.test.tsx`: summary card shows label, amount, caption and optional chip; tiles render exactly four with icon and label, each at least 48 px and calling `onPress`
- [X] T011 [P] [US1] `__tests__/components/DetailCard.test.tsx` (DetailCard with IconRow: icon, label, right-aligned amount, optional chip and meta) and `StatusChip.test.tsx` (green, red and amber tones each carry a text label)
- [X] T012 [P] [US1] `__tests__/components/Buttons.test.tsx`: `PrimaryButton` and `OutlinedButton` full width and at least 48 px high; `BigButton` maps `contained` and `outlined` to them and keeps its testID and label behaviour

### Implementation

- [X] T013 [P] [US1] `src/components/SummaryCard.tsx` per [contracts/components.md](./contracts/components.md): blue card, 16 radius, hero amount type, prototype caption colour, optional chip and progress bar
- [X] T014 [P] [US1] `src/components/QuickActionTiles.tsx`: four-column grid of tiles (icon above a short label), minimum height from tokens, works at 360 px
- [X] T015 [P] [US1] `src/components/DetailCard.tsx` and `src/components/IconRow.tsx`: white card with soft shadow and `line` dividers; row has an icon tile, label, optional meta, right-aligned amount and optional chip, at least 48 px high
- [X] T016 [P] [US1] Re-theme `src/components/StatusChip.tsx` keeping its props and testID: tones `ok`, `bad`, `warn`, `info`, `neutral` (existing `success` and `warning` names map to `ok` and `warn`), always with a text label
- [X] T017 [P] [US1] `src/components/PrimaryButton.tsx` and `src/components/OutlinedButton.tsx` (full width, button radius, at least 48 px); turn `src/components/BigButton.tsx` into the thin wrapper described in components.md
- [X] T018 [P] [US1] Re-theme `src/components/FormField.tsx` (48 px inputs, input radius, `line` borders, focus ring, same labels, hints, errors and testIDs), `CenteredMessage.tsx`, `DialogButton.tsx` and `ScopeSwitcher.tsx` with no prop or testID changes
- [X] T019 [P] [US1] `src/components/ScreenContainer.tsx` (page background, content centred at `Theme.layout` max width, screen padding) and `src/components/ComingSoon.tsx`
- [X] T020 [US1] Run the whole existing suite and fix any test that depended on old styling details; document each edited test in `checklists/baseline.md` with the reason (layout or wording only)

**Checkpoint**: shared components exist and are used by existing screens only through their unchanged props.

---

## Phase 4: User Story 2 - Top bar and bottom navigation by role (P1)

**Goal**: A top bar showing apartment, block, flat and month, and a four-tab bottom bar for owners and admins.

**Independent Test**: Sign in as an owner and as an admin and check the tabs, active highlight, context line, "coming soon" tabs and keyboard behaviour.

### Tests

- [X] T021 [P] [US2] `__tests__/components/navigation.test.ts`: the tab set for each role has exactly the four tabs and tiles in data-model.md `Navigation set.tabs` and `Navigation set.tiles`; `matches(pathname)` marks the right tab for every existing route
- [X] T022 [P] [US2] `__tests__/components/BottomNav.test.tsx`: owner and admin labels, active tab highlighted, each item at least 48 px, tap navigates; hidden when the keyboard is open
- [X] T023 [P] [US2] `__tests__/components/AppTopBar.test.tsx`: shows apartment, block, flat (owners) and month when given; back button when possible; scope switch only when several scopes

### Implementation

- [X] T024 [US2] `src/components/navigation.ts`: role-based tab and tile definitions with `href(blockId)` and `matches(pathname)` exactly as in [contracts/screens.md](./contracts/screens.md) and research R5; unbuilt destinations point to `/coming-soon?title=...`
- [X] T025 [P] [US2] `src/components/AppTopBar.tsx` replacing `AppHeader.tsx` (navy bar, context line, month, greeting slot, back, scope switch); keep the current accessibility labels ("Back", "Switch block or flat")
- [X] T026 [P] [US2] `src/components/BottomNav.tsx` (icon and label tabs, active in primary, bar height from tokens) and a `useKeyboardOpen` hook in `src/components/useKeyboardOpen.ts` (RN `Keyboard` events on native, visual viewport height on web)
- [X] T027 [US2] Rebuild `app/(app)/_layout.tsx` as the shell: `AppTopBar`, routed screen inside `ScreenContainer`, `BottomNav` for the current scope's role, keeping `useClaimInvitations`, `ScopeProvider`, the scope switcher dialog and the notice snackbar; super admin (no scope) gets the top bar only
- [X] T028 [P] [US2] `app/(app)/coming-soon.tsx` using `ComingSoon` with a `title` search param
- [X] T029 [P] [US2] `app/(app)/profile.tsx` (name, email, role, switch apartment or block, sign out) and `app/(app)/settings.tsx` (links to apartment settings for apartment admins and block settings, switch scope, sign out); move the sign-out, apartment settings and block settings actions out of the old header into these screens without changing what they do
- [X] T030 [P] [US2] `app/(app)/blocks/[blockId]/block.tsx`: owner Block tab, read-only tanker summary for the selected month using the existing tanker hooks and `SummaryCard` and `DetailCard`

---

## Phase 5: User Story 3 - Greeting and home screens (P1)

**Goal**: Owner and admin Home with greeting, blue summary card, four tiles and detail cards from existing data.

**Independent Test**: Sign in as an owner with a generated bill and as an admin and compare Home with the prototype.

### Tests

- [X] T031 [P] [US3] `__tests__/features/home/greeting.test.ts`: first word of the owner name; email local part for admins; fallback to plain "Namaste" (data-model.md `Home summary.greeting name`)
- [X] T032 [P] [US3] `__tests__/features/home/OwnerHome.test.tsx`: shows the greeting, the latest bill total in Indian format in the blue card, the water line with litres and KL, the maintenance line, four tiles (Pay, Bills, Water, Expenses); "no bill yet" card when none; Pay and Expenses open coming soon
- [X] T033 [P] [US3] `__tests__/features/home/AdminHome.test.tsx`: shows the greeting, the month's tanker total cost with tankers and KL in the blue card, four tiles (Readings, Tankers, Expense, Verify), readings-entered card and an amber chip when bills are out of date

### Implementation

- [X] T034 [P] [US3] `src/features/home/greeting.ts` (pure) and `src/features/home/api.ts`: `useOwnerName(flatId)` from `flats`, `useLatestOwnBill()` selecting the newest `bills` row (data-model.md `Home summary.owner key amount`, `Home summary.owner lines`), and admin reads from `tanker_month_summary` and `billing_sheet` (data-model.md `Home summary.admin key amount`, `Home summary.admin lines`); reads only, no calculation
- [X] T035 [P] [US3] `src/features/home/OwnerHome.tsx` and `src/features/home/AdminHome.tsx` using `SummaryCard`, `QuickActionTiles`, `DetailCard` and `IconRow`, `StatusChip`
- [X] T036 [US3] Replace `app/(app)/index.tsx` with the role Home: loading, error and "no block yet" states as today (same texts and buttons), then `OwnerHome` or `AdminHome` by `current.isAdmin`; remove the redirect to the flat list

---

## Phase 6: User Story 4 - Restyle every existing screen (P2)

**Goal**: Every existing screen uses the shared components with unchanged behaviour.

**Independent Test**: Walk each screen in light and dark mode and compare with the prototype; every action gives the same result and messages.

### Auth and setup

- [X] T037 [P] [US4] Restyle `app/(auth)/sign-in.tsx` and `app/(auth)/_layout.tsx`: app name and welcome on a blue card, email field, `PrimaryButton` "Send link", `OutlinedButton` Google, same options and messages; keep `__tests__` for sign-in passing
- [X] T038 [P] [US4] Restyle `app/(app)/admin/apartments/new.tsx` and `src/features/platform/components/ApartmentForm.tsx` (form cards, 48 px inputs, primary Save); tests in `__tests__/features/platform/` stay green

### Flats and settings

- [X] T039 [P] [US4] Restyle `app/(app)/blocks/[blockId]/flats/index.tsx`, `src/features/flats/components/FlatListItem.tsx` and `src/features/invitations/components/InviteButton.tsx`: a summary card (flats and joined counts), one `DetailCard` of flats with icon, number, owner and chips (green joined, red or amber invite states), Add flat as `PrimaryButton`; keep the Tanker deliveries and Water bills buttons as outlined buttons; update `__tests__/features/flats/*` only for layout
- [X] T040 [P] [US4] Restyle `app/(app)/blocks/[blockId]/flats/new.tsx`, `flats/[flatId].tsx`, `src/features/flats/components/FlatForm.tsx`, `MeterSection.tsx`, `BlockAdminAction.tsx`
- [X] T041 [P] [US4] Restyle `app/(app)/apartment/settings.tsx`, `app/(app)/blocks/[blockId]/settings.tsx`, `src/features/settings/components/SettingsFields.tsx`, `BlockSettingRow.tsx` (grouped form cards, inherited or overridden chips) and `src/features/audit/AuditHistory.tsx`

### Tankers

- [X] T042 [P] [US4] Restyle `app/(app)/blocks/[blockId]/tankers/index.tsx` and `src/features/tankers/components/MonthSummary.tsx`, `MonthContent.tsx`, `MonthPicker.tsx`, `DeliveryListItem.tsx`: blue card with total cost, tankers and KL plus average rate and cost per KL, truck-icon rows with amounts right-aligned, Add delivery `PrimaryButton`; month in the top bar
- [X] T043 [P] [US4] Restyle `app/(app)/blocks/[blockId]/tankers/new.tsx` and `src/features/tankers/components/DeliveryForm.tsx`

### Readings and bills

- [X] T044 [P] [US4] Restyle `app/(app)/blocks/[blockId]/billing/index.tsx` and `src/features/billing/components/ReadingRow.tsx`, `LowerReadingDialog.tsx`, `WarningDialog.tsx`: blue card with the month's rate per KL and flats entered, white card rows (previous reading, 48 px input, litres used), amber chips for rollover and warnings, Generate bills `PrimaryButton`
- [X] T045 [P] [US4] Restyle `app/(app)/blocks/[blockId]/billing/bills.tsx` and `src/features/billing/components/BillList.tsx` (`BillList`, `GenerateBar`): bill cards with water and maintenance icon rows, prominent total, amber chip when out of date; owners still see only their own bill
- [X] T046 [US4] After each screen group above, run the related existing tests and fix layout-only breakages; list every edited test in `checklists/baseline.md`

---

## Phase 7: User Story 5 - Readable and responsive for everyone (P2)

**Goal**: Indian formats, minimum sizes, centred layout on large screens, and automated enforcement.

**Independent Test**: Check each screen at 360, 400 and 1280 px in both themes, and run the lint rule and theme test.

### Tests

- [X] T047 [P] [US5] `__tests__/lib/format.test.ts` additions: `formatLitres(45200)` gives "45,200 L", `formatLitres(1500000)` gives "15,00,000 L", `formatKl` groups in the Indian style for large values while keeping "230 KL" and "10.5 KL", and amounts like ₹62,480 and ₹1,00,000 stay correct
- [X] T048 [P] [US5] `__tests__/components/ScreenContainer.test.tsx`: content is centred with the max width on wide windows and full width at 360 px; no fixed width over 360

### Implementation

- [X] T049 [US5] Extend `src/lib/format.ts` with `formatLitres` and Indian grouping in `formatKl` (string operations on whole numbers only, per research R7) and use them wherever litres and KL are displayed in migrated screens and components
- [X] T050 [US5] Add the ESLint rule to `eslint.config.js`: `no-restricted-syntax` selectors that reject colour string literals (`#hex`, `rgb(`) and non-zero numeric literals for `fontSize`, `lineHeight`, `padding*`, `margin*`, `gap` and `borderRadius` in `app/**`, `src/features/**` and `src/components/**`, excluding `src/theme/**` (research R8); fix every remaining literal reported
- [X] T051 [US5] Audit every screen and component for text under 16 px (secondary under 14 px) and tap targets under 48 px; fix through tokens only; verify at 360 px and 400 px that nothing needs horizontal scrolling
- [X] T052 [P] [US5] Update `theme_color` in `app.json` and `public/manifest.json` to the navy `#0B1F44` and `background_color` to the page background; confirm the installed PWA looks right (add the values to `tokens.ts` consumers only where the config cannot import tokens, and note the duplicated hex in a comment)

---

## Phase 8: User Story 6 - Nothing else changes (P3)

**Goal**: Prove no business rule, calculation, data, permission or message changed.

**Independent Test**: Full suites pass and the same data shows identical values before and after.

- [X] T053 [P] [US6] Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build:web`; compare with the baseline from T001; fix any regression without weakening assertions
- [ ] T054 [P] [US6] Run `npm run db:test` and confirm all database tests still pass (no migration changed)
- [ ] T055 [US6] Side-by-side check on seeded data (owner and admin): amounts, litres, dates, names, permissions and error messages identical to before; record results in `checklists/baseline.md`

---

## Phase 9: Polish and Cross-Cutting

- [ ] T056 [P] Compare every screen with `docs/ui/hybrid-prototype.html` in light and dark at 360 px, 400 px and 1280 px and note any visual gaps in `checklists/quickstart-run.md`
- [ ] T057 [P] Update `.github/workflows/ci.yml` only if needed so lint (with the new rule), typecheck, Jest and the web build run; no new secrets
- [ ] T058 Run the manual scenarios in [quickstart.md](./quickstart.md) and record the result in `specs/005-hybrid-ui-restyle/checklists/quickstart-run.md`
- [ ] T059 [P] Remove `src/components/AppHeader.tsx` once nothing imports it, and update `README.md` with a short "UI design system" note (theme file, shared components, lint rule)

---

## Dependencies and Order

- Setup (P1) then Foundational (P2) block all stories.
- US1 (components) is the base for everything else. US2 (shell and navigation) needs US1. US3 (Home) needs US1 and US2. US4 (screen restyles) needs US1 and can run after US2 so screens render inside the new shell. US5 formats can start after Foundational; the lint rule (T050) runs after US4 so it does not block work in progress. US6 is the final gate.
- Within a story: tests, then components or hooks, then screens.
- Migrate and test one screen group at a time, keeping the suite green after each (T020, T046).

```text
Setup -> Foundational -> US1 -> US2 -> US3
                           \-> US4 (after US2) -> US5 (lint rule) -> US6
US5 (format helpers T047, T049) can start after Foundational
```

## Parallel Examples

- US1: T010, T011, T012 together; then T013 to T019 together (different files).
- US2: T021, T022, T023 together; then T025, T026, T028, T029, T030 together.
- US3: T031, T032, T033 together; then T034 and T035 together.
- US4: the screen groups T037 to T045 are independent files and can run in parallel; run their tests after each group.
- US5: T047 and T048 together.

## Implementation Strategy

- **MVP**: Phases 1 to 4 (Setup, Foundational, US1, US2): the shared theme and components plus the top bar and bottom navigation, visible on every existing screen.
- **Increment**: US3 (Home screens), then US4 group by group (auth and setup, flats and settings, tankers, readings and bills), then US5 (formats, lint rule, PWA colours), then the US6 regression gate.
- Constitution gates: Principle IX (existing tests stay green) and Principle X (theme test, lint rule, minimum sizes). Do not mark a story done until its tests pass.

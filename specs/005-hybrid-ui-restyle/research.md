# Research: Hybrid UI Restyle

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-25

## R1. Design tokens from the prototype

- **Decision**: Take every value from `docs/ui/hybrid-prototype.html`:

  | Token | Light | Dark |
  |---|---|---|
  | navy (top bar) | `#0B1F44` | `#0B1F44` |
  | primary | `#0B5CFF` | `#0B5CFF` |
  | background | `#F2F5FB` | `#0B1220` |
  | card | `#FFFFFF` | `#141C2E` |
  | text | `#0B1F44` | `#E6ECF7` |
  | muted | `#5D6B85` | `#97A3BA` |
  | line | `#E1E7F2` | `#24304A` |
  | icon background | `#EAF1FF` | `#1B2A4A` |
  | ok / ok background | `#166534` / `#DCFCE7` | `#86EFAC` / `#13301F` |
  | bad / bad background | `#BE123C` / `#FFE4E6` | `#FDA4AF` / `#3A1820` |
  | warn / warn background | `#B45309` / `#FEF3C7` | `#FCD34D` / `#33260C` |

  Shape and size: card radius 16, button radius 12, input radius 10, chip radius pill, icon tile 36 with radius 12, quick tile minimum height 72, card shadow soft. Type: body 16, row text 15 raised to 16, hero amount 30 bold, top bar title 21, captions raised from 12 and 13 to 14, bottom-nav labels raised from 11 to 14, inputs 44 raised to 48, buttons 48 minimum height, navigation item width 56 raised to 48 tap height with a taller bar.
- **Rationale**: The user asked for the prototype's layout, colours and sizes; Principle X sets the minimums that win where the prototype is smaller.
- **Alternatives**: A re-derived palette was rejected because it would drift from the prototype.

## R2. Contrast follows the prototype (decision made)

- **Decision**: Use the prototype's colour pairs exactly, in both themes, including the white-on-`#0B5CFF` summary card and its light-blue captions (`#CFE0FF`). Constitution v1.1.1 records that prototype pairs are accepted as designed and must not be weakened; any pair the prototype does not define must reach 4.5:1 for text and 7:1 for body text and amounts of normal size. Size minimums are unchanged (body 16, secondary 14, tap target 48).
- **Measured ratios of the prototype's pairs** (WCAG relative luminance): white on primary 5.27:1; `#CFE0FF` caption on primary about 3.96:1; muted `#5D6B85` on `#F2F5FB` about 4.9:1; text navy on `#F2F5FB` about 14:1; chip text ok about 6.5:1, bad about 5.0:1, warn about 4.7:1; dark-theme pairs are higher.
- **Theme test**: asserts the minimum sizes, asserts each prototype pair is at least its measured ratio (so it can only get stronger), and applies the numeric thresholds to any new pair.
- **Rationale**: Honours your instruction to follow the prototype's colour contrast while keeping a guard against regressions.
- **Note**: The 3.96:1 caption on the blue card is below 4.5:1; it is accepted because it is the prototype's design. Text on the blue card should stay 14 px or larger, and `muted` stays for secondary text only.

## R3. Theme architecture

- **Decision**: `src/theme/tokens.ts` is the only file with literal colours and sizes. `src/theme/index.ts` builds `lightTheme` and `darkTheme` from `MD3LightTheme` and `MD3DarkTheme`, mapping primary, onPrimary, background, surface, onSurface, outline, error and containers to the tokens, and adds a typed `tokens` object (spacing, radii, type, extra colours such as navy, line, icon background and the ok, bad and warn pairs) via Paper's `MD3Theme` extension. `useAppTheme()` returns that typed theme. `useStyles(factory)` memoises `StyleSheet.create(factory(theme))` per theme, so components never touch literals.
- **Rationale**: One file to change for a new look (SC-006); typed tokens give editor autocomplete and catch typos.
- **Alternatives**: A plain constants file next to Paper's theme was rejected because dark mode would need duplicated lookups.

## R4. Components and migration of existing ones

- **Decision**: Add `AppTopBar`, `SummaryCard`, `QuickActionTiles`, `DetailCard`, `IconRow`, `PrimaryButton`, `OutlinedButton`, `BottomNav`, `ScreenContainer`, `ComingSoon`. Re-theme `StatusChip` (green, red, amber, plus neutral and info), `FormField`, `CenteredMessage`, `DialogButton` and `ScopeSwitcher` keeping their props, labels and testIDs. `BigButton` stays as a wrapper that renders `PrimaryButton` for `contained` and `OutlinedButton` for `outlined`, so no import changes are forced. `AppHeader` is replaced by `AppTopBar` in the shell.
- **Icons**: `MaterialCommunityIcons` from `@expo/vector-icons` (already a dependency, works on web and native): water `water`, maintenance `home-city`, tanker `truck`, electricity `flash`, watchman `shield-account`, lift `elevator`, generator `engine`, pay `credit-card`, bills `receipt`, expenses `chart-bar`, readings `counter`, verify `check-decagram`.
- **Rationale**: Keeps the current tests and imports valid while moving the look to shared parts.

## R5. App shell and navigation

- **Decision**: `app/(app)/_layout.tsx` renders `AppTopBar`, the routed screen inside `ScreenContainer`, and `BottomNav`. The tab set comes from the current scope: owner (Home `/`, Bills `/blocks/:id/billing/bills`, Block `/blocks/:id/block`, Profile `/profile`) and admin (Home `/`, Flats `/blocks/:id/flats`, Reports `/coming-soon?title=Reports`, Settings `/settings`). The active tab is matched from the pathname by rules in `navigation.ts`. Tiles: owner Pay (coming soon), Bills, Water (`/blocks/:id/tankers`, read-only for owners), Expenses (coming soon); admin Readings (`/blocks/:id/billing`), Tankers (`/blocks/:id/tankers`), Expense (coming soon), Verify (coming soon). The bottom bar is hidden while the keyboard is open (React Native `Keyboard` events on native; on web the visual viewport height versus the window height). A user with no scope (super admin) gets the top bar only.
- **Rationale**: A custom shell keeps all current routes and deep links; Expo Router `Tabs` would force a route restructure with no user benefit.
- **Alternatives**: `Tabs` layout was rejected for that reason.

## R6. Home screens use existing data only

- **Decision**: No database change. Greeting: owner first name from `flats.owner_name` for the owner's flat (readable by block members under existing RLS); admin name from the email local part, falling back to "Namaste". Owner Home: latest bill via `from('bills')...order('billing_month', {ascending:false}).limit(1)` (RLS limits owners to their own flat) for the blue card, detail lines for water (litres and KL) and maintenance with icons and right-aligned amounts, or a "no bill yet" card. Admin Home: the month's tanker totals from `tanker_month_summary` for the blue card, and cards for readings entered (from `billing_sheet`) and bill status with amber chips for out-of-date bills. All figures are read and formatted, never calculated, on the client.
- **Rationale**: Honours Principle VI and the spec's "existing data only" assumption.

## R7. Indian number format

- **Decision**: `formatPaise` already groups in the Indian style (₹62,480, ₹1,00,000). Add `formatLitres(n)` ("45,200 L" with Indian grouping) and make `formatKl` group the whole part Indian-style while keeping existing outputs for values under 1,000 (so "230 KL" and "10.5 KL" do not change). All strings use string operations on whole numbers, as before.
- **Rationale**: Meets FR-012 without float formatting or locale surprises.

## R8. Enforcement of Principle X

- **Decision**: (1) A Jest test in `__tests__/theme/theme.test.ts` computes contrast for every text and background pair in both themes against the R2 rules and checks minimum sizes (body 16, secondary 14, tap target 48). (2) An ESLint `no-restricted-syntax` rule in `eslint.config.js`, applied to `app/**`, `src/features/**` and `src/components/**` (not `src/theme/**`), rejects string literals that look like colours (`#hex`, `rgb(`), and numeric literals (other than 0) for `fontSize`, `lineHeight`, `padding*`, `margin*`, `gap`, `borderRadius` in object properties. The rule is switched on in the last migration step so it does not block work in progress.
- **Rationale**: Makes the constitution's rule testable with no new dependency.
- **Alternatives**: A custom ESLint plugin was rejected as heavier than `no-restricted-syntax` selectors.

## R9. Migration order and keeping tests green

- **Decision**: Land in layers so each step leaves the suite green: (1) tokens, theme, hooks, helpers and the theme test; (2) shared components with their own tests, keeping `BigButton`, `StatusChip`, `FormField` APIs; (3) shell, navigation and new routes; (4) Home screens; (5) per-feature screens, one feature at a time (auth, setup, flats, settings, tankers, billing); (6) turn on the lint rule and fix the remaining literals; (7) update `theme_color` in `app.json` and `public/manifest.json` to the navy. Existing testIDs, accessibility labels and visible strings are preserved; a test is edited only for layout or wording, never for a rule, amount or access assertion.
- **Rationale**: Delivers FR-015 and FR-016 by construction.

## R10. Responsiveness

- **Decision**: `ScreenContainer` centres content with a maximum width of 640 and full-width backgrounds; the top bar and bottom bar background spans the screen with their content aligned to the same column. Layouts use flexible widths from 360 up; nothing uses fixed widths over 360. Safe-area insets are respected. Text uses the theme type scale so larger browser text scales layouts.
- **Rationale**: Mobile-browser first, comfortable on desktop (FR-013).

## R11. Free-plan operation

- **Decision**: No new service, package or cost. CI runs the existing lint, typecheck, Jest and web build, now including the new rule and tests.

## R12. Out of scope

- **Decision**: Expenses and AMC screens, payments, reports, balances, due dates, UPI, PDF and push remain later features and will use these components. Their tiles and tabs open the shared "coming soon" screen.

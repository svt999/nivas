# Quickstart: Validating the Hybrid UI Restyle

**Plan**: [plan.md](./plan.md) | **Contracts**: [contracts/](./contracts/) | **Prototype**: [docs/ui/hybrid-prototype.html](../../docs/ui/hybrid-prototype.html)

## Prerequisites

- Node.js 22 (PowerShell), Docker Desktop running, Supabase local stack started, `npm install` completed, `.env.local` set.
- Open `docs/ui/hybrid-prototype.html` in a browser for side-by-side comparison.

## Setup

```powershell
npm run db:reset
npm run web          # http://localhost:8081
```

No database migration is added by this feature.

## Automated checks

```powershell
npm test             # all existing tests plus the new theme, format, component, home and navigation tests
npm run lint         # includes the hard-coded colour, spacing and font-size rule
npm run typecheck
npm run db:test      # unchanged database tests must still pass
npm run build:web
```

Expected: everything passes with no weakened assertions.

## Manual scenarios

1. **Theme (US1)**: open every screen in light and dark mode (switch the device or browser theme) and compare with the prototype. Change `primary` in `src/theme/tokens.ts`, reload, and confirm every screen follows.
2. **Navigation (US2)**: sign in as an owner (for example `ba.a@test.local` as owner of A-103): tabs Home, Bills, Block, Profile. Sign in as `aa.x@test.local`: tabs Home, Flats, Reports, Settings. Open each tab; Reports opens "coming soon". Switch scope for a user with two blocks and watch the bars follow. Focus a text field on a phone-width browser: the bottom bar stays out of the way.
3. **Home (US3)**: owner Home shows "Namaste, <first name>", the latest bill in the blue card and the water and maintenance lines; admin Home shows the tanker total for the month, four tiles and the readings and bills cards. Tiles Pay, Expenses, Expense and Verify open "coming soon".
4. **Screens (US4)**: walk sign-in, Add apartment, flats list and form, apartment and block settings, tankers (month and Add delivery), readings and bills. Every action gives the same result and messages as before.
5. **Readability (US5)**: at 360 px, 400 px and 1280 px wide: no horizontal scroll, text at least 16 px, tap targets at least 48 px, content centred above 640 px, amounts like ₹1,00,000 and "45,200 L".
6. **No behaviour change (US6)**: compare values on the same data before and after (amounts, litres, dates, names); confirm an owner still cannot see admin controls.

## Expected outcome

All scenarios match the spec's acceptance scenarios, the existing test suite passes unchanged in meaning, and the lint rule reports zero hard-coded colours, spacing or font sizes.

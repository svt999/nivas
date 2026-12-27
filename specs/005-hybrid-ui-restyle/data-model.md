# Data Model: Hybrid UI Restyle

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-12-25

## Database

No change. This feature adds no tables, columns, policies, functions or migrations, and changes no stored data.

## Client-side models

These are display structures only. None is stored.

### Theme (`src/theme/tokens.ts`)

| Part | Contents |
|---|---|
| colours (light, dark) | navy, primary, onPrimary, background, card, text, muted, line, iconBackground, ok, okBackground, bad, badBackground, warn, warnBackground, focus ring |
| spacing | named scale used by every layout (see [design-tokens.md](./contracts/design-tokens.md)) |
| radii | card, button, input, chip, icon tile |
| type | body, secondary, rowTitle, title, topBarTitle, heroAmount, label (sizes and line heights) |
| touch | minimum tap target (48), minimum bottom-nav height |
| layout | maximum content width (640) |

### Navigation set (`src/components/navigation.ts`)

| Field | Rules |
|---|---|
| role | `owner` or `admin`, from the current scope's `isAdmin` |
| tabs | exactly four per role: owner Home, Bills, Block, Profile; admin Home, Flats, Reports, Settings |
| tab | `key`, `label`, `icon`, `href(blockId)`, `matches(pathname)` |
| tiles | exactly four per role: owner Pay, Bills, Water, Expenses; admin Readings, Tankers, Expense, Verify; each with `icon`, `label`, `href` or `comingSoon` |

### Home summary (`src/features/home/`)

| Field | Source |
|---|---|
| greeting name | owner: first word of `flats.owner_name` for the owner's flat; admin: email local part; fallback none |
| owner key amount | latest row of `bills` for the owner's flat: `total_paise`, `billing_month` |
| owner lines | `bills.water_charge_paise` with `bills.litres_used`, `bills.fixed_maintenance_paise` |
| admin key amount | `tanker_month_summary`: `total_cost_paise`, `total_tankers`, `total_litres` |
| admin lines | `billing_sheet`: readings entered of active flats; count of `bill_status = 'out_of_date'` |

All values are whole paise or litres from existing queries and are formatted only.

## Relationships

```text
Theme -> every shared component -> every screen
Navigation set <- current scope role (ScopeProvider)
Home summary <- existing queries (bills, tanker_month_summary, billing_sheet, flats)
```

## State

```text
Theme: light | dark   (follows the device setting; no in-app switch)
Bottom bar: visible | hidden (while the keyboard is open)
```

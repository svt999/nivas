# Contract: Screens

Every screen uses `ScreenContainer`, the shared top bar and (for the main areas) the bottom bar. Each main screen starts with one blue `SummaryCard`, then tiles or white `DetailCard`s, with `PrimaryButton` and `OutlinedButton` for actions. Business behaviour is unchanged.

| Route | Role | Summary card (key amount) | Body | Notes |
|---|---|---|---|---|
| `(auth)/sign-in` | everyone | none (app name and short welcome) | email field, primary "Send link", outlined Google, phone option when enabled | same options and messages as today |
| `(app)/index` Home (owner) | owner | latest bill total, month, "no bill yet" when none | tiles Pay, Bills, Water, Expenses; detail card: water (litres and KL), maintenance | greeting "Namaste, first name" |
| `(app)/index` Home (admin) | admin | month tanker total cost with KL and tankers | tiles Readings, Tankers, Expense, Verify; cards: readings entered, bills status (amber when out of date) | greeting from email name |
| `(app)/profile` | owner | none | name, email, role, switch apartment or block, sign out | new |
| `(app)/settings` | admin | none | links to apartment settings (apartment admin) and block settings, switch scope, sign out | new hub; existing settings screens unchanged in behaviour |
| `blocks/[blockId]/block` | owner | month tanker total and KL (read-only) | tanker summary lines | new Block tab |
| `(app)/coming-soon` | all | none | title and short message | Reports, Pay, Expenses, Expense, Verify |
| `blocks/[blockId]/flats/*` | admin | flat count and joined count | one white card of flats, an icon, number, owner and status chips; Add flat primary | flat form restyled |
| `apartment/settings`, `blocks/[blockId]/settings` | admin | none | grouped form cards; inherited or overridden shown as chips | same fields and validation |
| `blocks/[blockId]/tankers/*` | members; admin writes | month totals, average rate and cost per KL | delivery rows with a truck icon, count and rate, amount right; Add delivery primary | month in top bar |
| `blocks/[blockId]/billing/index` | admin | month rate per KL, flats entered | reading rows (previous reading, 48 px input, litres), amber chips for rollover and warnings; Generate bills primary | month in top bar |
| `blocks/[blockId]/billing/bills` | admin; owner own | month total of bills (admin) or own total (owner) | bill cards with water and maintenance icons, amounts right | amber chip when out of date |
| `admin/apartments/new` | super admin | none | restyled form | top bar only, no tabs |

Expenses and AMC screens do not exist yet; they will use `DetailCard`, `IconRow` (electricity, watchman, lift, generator icons) and `StatusChip` (amber for AMC due) when built.

## Rules

- No literal colours, spacing or font sizes in any of these files (lint rule from research R8).
- Amounts in Indian format (₹62,480); litres and KL grouped the same way.
- 360 to 400 px first; centred at a maximum width of 640 above that.
- Light and dark follow the device setting.

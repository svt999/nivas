# Contract: Shared Components

All components read the theme through `useAppTheme()` and `useStyles()`. None accepts a raw colour, size or spacing prop. All keep at least 48 px tap targets and text at least 16 px (secondary 14 px).

| Component | Props | Behaviour |
|---|---|---|
| `AppTopBar` | `apartment?`, `block?`, `flat?`, `month?`, `title`, `greeting?`, `onBack?`, `onSwitchScope?` | Navy bar: small line "Apartment · Block · Flat", month when given, title or greeting below; back button when the router can go back; scope switch when the user has several scopes |
| `SummaryCard` | `label`, `amount`, `caption?`, `chip?`, `progress?` | Blue card, 16 radius, amount in `heroAmount`, white captions; optional chip and progress bar |
| `QuickActionTiles` | `tiles: {icon, label, onPress, testID?}[]` (exactly four) | Four-column grid, each tile at least 72 px tall, icon above a short label; adapts to 360 px |
| `DetailCard` | `title?`, `children` | White card, 16 radius, soft shadow, rows separated by `line` |
| `IconRow` | `icon`, `label`, `meta?`, `amount?`, `chip?`, `onPress?` | Icon tile beside the label, amount right-aligned, minimum 48 px high; `meta` is secondary text |
| `StatusChip` | `label`, `tone: 'ok' \| 'bad' \| 'warn' \| 'info' \| 'neutral'`, `testID?` | Pill with a text label; green for paid or active, red for pending, amber for warnings |
| `PrimaryButton` | Paper `Button` props | Full width, 12 radius, 48 px or taller, filled primary |
| `OutlinedButton` | Paper `Button` props | Same shape, outlined in primary |
| `BigButton` | unchanged | Wrapper: `contained` renders `PrimaryButton`, `outlined` renders `OutlinedButton`, `text` stays a text button |
| `BottomNav` | `role`, `blockId`, `pathname` | Four tabs with icon and label (at least 14 px), active tab in primary and bold, hidden while the keyboard is open |
| `ScreenContainer` | `children`, `scroll?` | Page background, content centred with `layout.maxWidth`, screen padding `lg` |
| `ComingSoon` | `title`, `body?` | Shared placeholder with a back action |
| `FormField`, `CenteredMessage`, `DialogButton`, `ScopeSwitcher` | unchanged | Re-themed: inputs 48 px high with 10 radius, same labels and testIDs |

## Compatibility rules

- Existing testIDs, accessibility labels and visible strings stay the same on every migrated component and screen.
- `BigButton`, `StatusChip` and `FormField` keep their current props.
- Colour is never the only signal: chips always show a text label.

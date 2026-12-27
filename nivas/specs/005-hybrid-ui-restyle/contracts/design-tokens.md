# Contract: Design Tokens

Source: [docs/ui/hybrid-prototype.html](../../../docs/ui/hybrid-prototype.html). This file is the only place that may hold literal colours, spacing, radii and type sizes (`src/theme/tokens.ts`); everything else uses these names.

## Colours

| Token | Light | Dark | Used for |
|---|---|---|---|
| `navy` | `#0B1F44` | `#0B1F44` | top bar background |
| `primary` | `#0B5CFF` | `#0B5CFF` | summary card, primary buttons, active tab |
| `onPrimary` | `#FFFFFF` | `#FFFFFF` | text on primary and navy |
| `background` | `#F2F5FB` | `#0B1220` | page |
| `card` | `#FFFFFF` | `#141C2E` | white detail cards, bottom bar |
| `text` | `#0B1F44` | `#E6ECF7` | body text and amounts |
| `muted` | `#5D6B85` | `#97A3BA` | secondary text only |
| `line` | `#E1E7F2` | `#24304A` | dividers, input borders |
| `iconBackground` | `#EAF1FF` | `#1B2A4A` | icon tile behind each line item |
| `ok` / `okBackground` | `#166534` / `#DCFCE7` | `#86EFAC` / `#13301F` | paid, active, joined |
| `bad` / `badBackground` | `#BE123C` / `#FFE4E6` | `#FDA4AF` / `#3A1820` | pending, unpaid, problem |
| `warn` / `warnBackground` | `#B45309` / `#FEF3C7` | `#FCD34D` / `#33260C` | rollover, water gap, AMC due, out of date |
| `focus` | `#7FA8FF` | `#7FA8FF` | keyboard focus ring |

## Shape and size

| Token | Value | Notes |
|---|---|---|
| `radius.card` | 16 | cards, summary card, quick tiles |
| `radius.button` | 12 | primary and outlined buttons |
| `radius.input` | 10 | text inputs |
| `radius.chip` | pill | status chips |
| `radius.iconTile` | 12 | 36 px icon tile |
| `touch.min` | 48 | every tap target, including inputs and nav items |
| `layout.maxWidth` | 640 | centred column on large screens |
| shadow | soft, 2 px blur level of the prototype | cards only |

## Spacing scale

`xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `xxl` 32 (screen padding is `lg`; gap between cards is `md`).

## Type scale (px)

| Token | Size | Line height | Notes |
|---|---|---|---|
| `body` | 16 | 24 | minimum for body text |
| `secondary` | 14 | 20 | captions, chip text, nav labels (prototype 11 to 13 raised) |
| `rowTitle` | 16 | 24 | line items (prototype 15 raised) |
| `title` | 18 | 26 | card titles |
| `topBarTitle` | 21 | 28 | top bar heading |
| `heroAmount` | 30 | 38 | summary card amount, bold |

## Contrast rules the theme test asserts

- Every colour pair of the prototype keeps at least its measured ratio (white on primary 5.27:1, caption `#CFE0FF` on primary about 3.96:1, muted on background about 4.9:1, chip pairs 4.7:1 and above); the prototype's pairs are accepted as designed (constitution v1.1.1).
- Any pair the prototype does not define: text at least 4.5:1, and body text and amounts of normal size at least 7:1.
- `muted` is used only for secondary text.
- Captions on the blue card use the prototype's light blue and stay 14 px or larger.

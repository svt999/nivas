/**
 * The only file with literal colours, spacing, radii and type sizes (constitution Principle X).
 * Values come from docs/ui/hybrid-prototype.html; sizes are raised where the prototype is below the
 * constitution's minimums (all text 16, tap target 48).
 */

export type ColorTokens = {
  navy: string;
  primary: string;
  onPrimary: string;
  /** Light blue caption text used on the blue summary card (prototype `.hero .k`). */
  caption: string;
  background: string;
  card: string;
  text: string;
  muted: string;
  line: string;
  iconBackground: string;
  ok: string;
  okBackground: string;
  bad: string;
  badBackground: string;
  warn: string;
  warnBackground: string;
  /** Information messages and tags. */
  info: string;
  infoBackground: string;
  focus: string;
};

const light: ColorTokens = {
  navy: '#0B1F44',
  primary: '#0B5CFF',
  onPrimary: '#FFFFFF',
  caption: '#CFE0FF',
  background: '#F2F5FB',
  card: '#FFFFFF',
  text: '#0B1F44',
  muted: '#5D6B85',
  line: '#E1E7F2',
  iconBackground: '#EAF1FF',
  ok: '#166534',
  okBackground: '#DCFCE7',
  bad: '#BE123C',
  badBackground: '#FFE4E6',
  warn: '#B45309',
  warnBackground: '#FEF3C7',
  info: '#0B5CFF',
  infoBackground: '#EAF1FF',
  focus: '#7FA8FF',
};

const dark: ColorTokens = {
  navy: '#0B1F44',
  primary: '#0B5CFF',
  onPrimary: '#FFFFFF',
  caption: '#CFE0FF',
  background: '#0B1220',
  card: '#141C2E',
  text: '#E6ECF7',
  muted: '#97A3BA',
  line: '#24304A',
  iconBackground: '#1B2A4A',
  ok: '#86EFAC',
  okBackground: '#13301F',
  bad: '#FDA4AF',
  badBackground: '#3A1820',
  warn: '#FCD34D',
  warnBackground: '#33260C',
  info: '#9CC2FF',
  infoBackground: '#1B2A4A',
  focus: '#7FA8FF',
};

export const palette = { light, dark } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { card: 16, button: 12, input: 10, iconTile: 12, chip: 999 } as const;

type TextStyleToken = { fontSize: number; lineHeight: number };

export const type = {
  /** Minimum for body text. */
  body: { fontSize: 16, lineHeight: 24 },
  /** Captions, chips and navigation labels: all text is at least 16 px (constitution v2.0.0 X). */
  secondary: { fontSize: 16, lineHeight: 22 },
  rowTitle: { fontSize: 16, lineHeight: 24 },
  bodyLarge: { fontSize: 18, lineHeight: 26 },
  title: { fontSize: 18, lineHeight: 26 },
  titleLarge: { fontSize: 24, lineHeight: 32 },
  label: { fontSize: 17, lineHeight: 24 },
  topBarTitle: { fontSize: 21, lineHeight: 28 },
  heroAmount: { fontSize: 30, lineHeight: 38 },
} as const satisfies Record<string, TextStyleToken>;

export const touch = { min: 48 } as const;

export const size = {
  iconTile: 36,
  icon: 22,
  tileMin: 72,
  bottomNav: 64,
  /** Space the top bar takes, so messages appear just below it. */
  topBar: 72,
  progress: 8,
  border: 1.5,
  dialogList: 420,
  receiptPreview: 240,
  /** Maintenance register table: one column. */
  tableColumn: 120,
} as const;

/** Phone-first column; centred on wider screens (prototype phone is 375 px). */
export const layout = { maxWidth: 400 } as const;

export const shadow = { opacity: 0.07, radius: 10, offsetY: 2, elevation: 2 } as const;

export const tokens = { spacing, radius, type, touch, size, layout, shadow };
export type Tokens = typeof tokens & { colors: ColorTokens };

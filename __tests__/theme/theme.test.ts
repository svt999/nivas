import { contrastRatio } from '@/theme/contrast';
import { darkTheme, lightTheme, TAP_TARGET } from '@/theme';
import { layout, palette, size, touch, type } from '@/theme/tokens';

describe('theme sizes (constitution Principle X)', () => {
  it('keeps the minimum text sizes and tap target', () => {
    expect(type.body.fontSize).toBeGreaterThanOrEqual(16);
    expect(type.rowTitle.fontSize).toBeGreaterThanOrEqual(16);
    expect(type.secondary.fontSize).toBeGreaterThanOrEqual(16);
    for (const token of Object.values(type)) {
      expect(token.fontSize).toBeGreaterThanOrEqual(16);
    }
    expect(touch.min).toBeGreaterThanOrEqual(48);
    expect(TAP_TARGET).toBe(touch.min);
    expect(size.bottomNav).toBeGreaterThanOrEqual(touch.min);
    expect(size.tileMin).toBeGreaterThanOrEqual(touch.min);
  });

  it('centres content at the prototype width', () => {
    expect(layout.maxWidth).toBe(400);
  });
});

describe('prototype colour pairs keep their measured contrast', () => {
  const l = palette.light;
  const d = palette.dark;

  it.each([
    ['white on primary (summary card)', l.onPrimary, l.primary, 5.2],
    ['caption on primary (summary card)', l.caption, l.primary, 3.9],
    ['muted on page', l.muted, l.background, 4.8],
    ['muted on card', l.muted, l.card, 5.3],
    ['text on page', l.text, l.background, 12],
    ['text on card', l.text, l.card, 12],
    ['ok chip', l.ok, l.okBackground, 6],
    ['bad chip', l.bad, l.badBackground, 5],
    ['warn chip', l.warn, l.warnBackground, 4.5],
    ['white on navy (top bar)', l.onPrimary, l.navy, 12],
    ['white on primary in dark', d.onPrimary, d.primary, 5.2],
  ])('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it.each([
    ['text on page', d.text, d.background, 7],
    ['text on card', d.text, d.card, 7],
    ['muted on page', d.muted, d.background, 4.5],
    ['muted on card', d.muted, d.card, 4.5],
    ['ok chip', d.ok, d.okBackground, 7],
    ['bad chip', d.bad, d.badBackground, 7],
    ['warn chip', d.warn, d.warnBackground, 7],
  ])('dark: %s', (_name, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('applies the numeric thresholds to body text and amounts on pages and cards', () => {
    for (const c of [l, d]) {
      expect(contrastRatio(c.text, c.background)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(c.text, c.card)).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('messages (feature 017, constitution XIV)', () => {
  it.each(['light', 'dark'] as const)('icons and text are readable in the %s theme', (mode) => {
    const c = palette[mode];
    for (const [icon, background] of [
      [c.ok, c.okBackground],
      [c.warn, c.warnBackground],
      [c.bad, c.badBackground],
      [c.info, c.infoBackground],
    ] as const) {
      expect(contrastRatio(icon, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.text, background)).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('Paper themes carry the tokens', () => {
  it('maps the prototype colours into both themes', () => {
    expect(lightTheme.colors.primary).toBe(palette.light.primary);
    expect(lightTheme.colors.background).toBe(palette.light.background);
    expect(darkTheme.colors.background).toBe(palette.dark.background);
    expect(darkTheme.colors.surface).toBe(palette.dark.card);
    expect(lightTheme.tokens.colors.navy).toBe('#0B1F44');
    expect(darkTheme.dark).toBe(true);
  });
});

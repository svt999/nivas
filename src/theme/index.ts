import { configureFonts, MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

import { palette, tokens, touch, type as typeScale, type ColorTokens, type Tokens } from './tokens';

/** Paper theme plus the shared design tokens (research R3). */
export type AppTheme = MD3Theme & { tokens: Tokens };

/** Minimum tap target in dp (Principle X). */
export const TAP_TARGET = touch.min;
export const PRIMARY = palette.light.primary;
export const PRIMARY_DARK_MODE = palette.dark.primary;

const fonts = configureFonts({
  config: {
    bodyLarge: typeScale.bodyLarge,
    bodyMedium: typeScale.body,
    bodySmall: typeScale.secondary,
    titleMedium: typeScale.title,
    titleLarge: typeScale.titleLarge,
    labelLarge: typeScale.label,
  },
});

function build(base: MD3Theme, c: ColorTokens, dark: boolean): AppTheme {
  return {
    ...base,
    dark,
    fonts,
    colors: {
      ...base.colors,
      primary: c.primary,
      onPrimary: c.onPrimary,
      primaryContainer: c.iconBackground,
      onPrimaryContainer: c.text,
      secondary: c.primary,
      onSecondary: c.onPrimary,
      secondaryContainer: c.iconBackground,
      onSecondaryContainer: c.text,
      background: c.background,
      onBackground: c.text,
      surface: c.card,
      onSurface: c.text,
      surfaceVariant: c.iconBackground,
      onSurfaceVariant: c.muted,
      outline: c.muted,
      outlineVariant: c.line,
      error: c.bad,
      errorContainer: c.badBackground,
      onErrorContainer: c.bad,
      elevation: {
        level0: 'transparent',
        level1: c.card,
        level2: c.card,
        level3: c.card,
        level4: c.card,
        level5: c.card,
      },
    },
    tokens: { ...tokens, colors: c },
  };
}

export const lightTheme: AppTheme = build(MD3LightTheme, palette.light, false);
export const darkTheme: AppTheme = build(MD3DarkTheme, palette.dark, true);

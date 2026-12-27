import { useMemo } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';

import type { AppTheme } from './index';

type Styles = { [key: string]: ViewStyle | TextStyle | ImageStyle };

/** The Paper theme with the shared design tokens (`theme.tokens`). */
export function useAppTheme(): AppTheme {
  return useTheme<AppTheme>();
}

/** Memoised styles built from the theme; define `factory` once at module level. */
export function useStyles<T extends Styles>(factory: (theme: AppTheme) => T): T {
  const theme = useAppTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
}

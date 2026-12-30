import { View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { formatDisplayDate } from '@/lib/dates';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

/** Feature 014: shown on every screen of the secretary view while an end date is set. */
export function SecretaryBanner({ endsOn }: { endsOn: string | null | undefined }) {
  const { tokens } = useAppTheme();
  const s = useStyles((t) => ({
    bar: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: t.tokens.spacing.sm,
      minHeight: t.tokens.touch.min,
      paddingHorizontal: t.tokens.spacing.lg,
      paddingVertical: t.tokens.spacing.sm,
      backgroundColor: t.tokens.colors.warnBackground,
    },
    text: { ...t.tokens.type.body, color: t.tokens.colors.text, flex: 1 },
  }));
  if (!endsOn) return null;
  return (
    <View style={s.bar} accessibilityRole="alert" testID="secretary-banner">
      <Icon source="account-clock" size={tokens.size.icon} color={tokens.colors.warn} />
      <Text style={s.text}>Secretary access until {formatDisplayDate(endsOn)}</Text>
    </View>
  );
}

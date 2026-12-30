import { View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

import { OutlinedButton } from './OutlinedButton';

type Props = {
  apartmentName: string;
  /** Suspended apartments are read-only while acting. */
  readOnly?: boolean;
  onExit: () => void;
  exiting?: boolean;
};

/** Shown on every screen while the super admin acts as an apartment's admin (feature 012). */
export function ActingBanner({ apartmentName, readOnly, onExit, exiting }: Props) {
  const { tokens } = useAppTheme();
  const s = useStyles((t) => ({
    banner: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: t.tokens.spacing.md,
      paddingHorizontal: t.tokens.spacing.lg,
      paddingVertical: t.tokens.spacing.sm,
      backgroundColor: t.tokens.colors.warnBackground,
    },
    body: { flex: 1 },
    title: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.warn, fontWeight: '700' as const },
    meta: { ...t.tokens.type.secondary, color: t.tokens.colors.text },
  }));

  return (
    <View
      style={s.banner}
      accessibilityRole="alert"
      accessibilityLabel={`Acting as platform admin in ${apartmentName}`}
      testID="acting-banner"
    >
      <Icon source="shield-account" size={tokens.size.icon} color={tokens.colors.warn} />
      <View style={s.body}>
        <Text style={s.title}>Acting as platform admin</Text>
        <Text style={s.meta}>
          {apartmentName}
          {readOnly ? ' · Suspended, view only' : ''}
        </Text>
      </View>
      <OutlinedButton onPress={onExit} loading={exiting} disabled={exiting} testID="acting-exit">
        Exit
      </OutlinedButton>
    </View>
  );
}

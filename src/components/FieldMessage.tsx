import { View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { useMessageLook } from '@/components/AppMessage';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

/** AppMessage in its compact form: a field's error with the cross icon, or its hint, under the field. */
export function FieldMessage({
  error,
  hint,
  testID,
}: {
  error?: string | null;
  hint?: string | null;
  testID?: string;
}) {
  const look = useMessageLook('error');
  const { size } = useAppTheme().tokens;
  const s = useStyles((t) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: t.tokens.spacing.xs,
      paddingHorizontal: t.tokens.spacing.sm,
      paddingVertical: t.tokens.spacing.xs,
    },
    error: { ...t.tokens.type.secondary, color: t.tokens.colors.bad, flex: 1 },
    hint: {
      ...t.tokens.type.secondary,
      color: t.tokens.colors.muted,
      paddingHorizontal: t.tokens.spacing.sm,
      paddingVertical: t.tokens.spacing.xs,
    },
  }));
  if (error) {
    return (
      <View style={s.row} role="alert" accessibilityLiveRegion="polite" testID={testID}>
        <View accessible accessibilityRole="image" accessibilityLabel={`${look.label}:`}>
          <Icon source={look.icon} size={size.icon} color={look.color} />
        </View>
        <Text style={s.error}>{error}</Text>
      </View>
    );
  }
  return hint ? <Text style={s.hint}>{hint}</Text> : null;
}

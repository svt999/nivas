import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

type Props = {
  icon: string;
  label: string;
  meta?: string;
  amount?: string;
  chip?: ReactNode;
  /** Extra content under the label and meta (for example a note). */
  extra?: ReactNode;
  amountTestID?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
  testID?: string;
};

/** One line item: an icon tile, the label, an optional chip and the amount aligned right. */
export function IconRow({
  icon,
  label,
  meta,
  amount,
  chip,
  extra,
  amountTestID,
  accessibilityLabel,
  onPress,
  testID,
}: Props) {
  const theme = useAppTheme();
  const s = useStyles((t) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: t.tokens.spacing.md,
      minHeight: t.tokens.touch.min,
      paddingVertical: t.tokens.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: t.tokens.colors.line,
    },
    tile: {
      width: t.tokens.size.iconTile,
      height: t.tokens.size.iconTile,
      borderRadius: t.tokens.radius.iconTile,
      backgroundColor: t.tokens.colors.iconBackground,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1 },
    label: { ...t.tokens.type.rowTitle, color: t.tokens.colors.text },
    meta: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
    amount: { ...t.tokens.type.rowTitle, color: t.tokens.colors.text, fontWeight: '700' },
  }));
  const content = (
    <>
      <View style={s.tile}>
        <Icon source={icon} size={theme.tokens.size.icon} color={theme.tokens.colors.primary} />
      </View>
      <View style={s.body}>
        <Text style={s.label}>{label}</Text>
        {meta ? <Text style={s.meta}>{meta}</Text> : null}
        {extra}
      </View>
      {chip}
      {amount ? (
        <Text style={s.amount} testID={amountTestID}>
          {amount}
        </Text>
      ) : null}
    </>
  );
  return onPress ? (
    <Pressable
      style={s.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {content}
    </Pressable>
  ) : (
    <View style={s.row} accessibilityLabel={accessibilityLabel} testID={testID}>
      {content}
    </View>
  );
}

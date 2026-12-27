import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

type Props = {
  label: string;
  amount: string;
  caption?: string;
  chip?: ReactNode;
  /** 0 to 1. */
  progress?: number;
  testID?: string;
  amountTestID?: string;
};

/** Blue card with the key amount at the top of a main screen (prototype `.hero`). */
export function SummaryCard({
  label,
  amount,
  caption,
  chip,
  progress,
  testID,
  amountTestID = 'summary-amount',
}: Props) {
  const s = useStyles((t) => ({
    card: {
      backgroundColor: t.tokens.colors.primary,
      borderRadius: t.tokens.radius.card,
      padding: t.tokens.spacing.lg,
      gap: t.tokens.spacing.xs,
    },
    label: { ...t.tokens.type.secondary, color: t.tokens.colors.caption },
    amount: { ...t.tokens.type.heroAmount, color: t.tokens.colors.onPrimary, fontWeight: '700' },
    caption: { ...t.tokens.type.secondary, color: t.tokens.colors.caption },
    chip: { alignSelf: 'flex-start', marginTop: t.tokens.spacing.xs },
    track: {
      height: t.tokens.size.progress,
      borderRadius: t.tokens.radius.chip,
      backgroundColor: t.tokens.colors.line,
      marginTop: t.tokens.spacing.sm,
      overflow: 'hidden',
    },
    fill: {
      height: t.tokens.size.progress,
      borderRadius: t.tokens.radius.chip,
      backgroundColor: t.tokens.colors.onPrimary,
    },
  }));
  const percent = progress === undefined ? 0 : Math.round(Math.min(Math.max(progress, 0), 1) * 100);
  return (
    <View style={s.card} testID={testID}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.amount} testID={amountTestID}>
        {amount}
      </Text>
      {caption ? <Text style={s.caption}>{caption}</Text> : null}
      {chip ? <View style={s.chip}>{chip}</View> : null}
      {progress !== undefined ? (
        <View style={s.track}>
          <View style={[s.fill, { width: `${percent}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

/** White card with soft shadow holding rows (prototype `.card`). */
export function DetailCard({
  title,
  children,
  testID,
}: {
  title?: string;
  children: ReactNode;
  testID?: string;
}) {
  const s = useStyles((t) => ({
    card: {
      backgroundColor: t.tokens.colors.card,
      borderRadius: t.tokens.radius.card,
      paddingHorizontal: t.tokens.spacing.lg,
      paddingVertical: t.tokens.spacing.sm,
      shadowColor: t.tokens.colors.navy,
      shadowOpacity: t.tokens.shadow.opacity,
      shadowRadius: t.tokens.shadow.radius,
      shadowOffset: { width: 0, height: t.tokens.shadow.offsetY },
      elevation: t.tokens.shadow.elevation,
    },
    title: {
      ...t.tokens.type.secondary,
      color: t.tokens.colors.muted,
      paddingTop: t.tokens.spacing.sm,
    },
  }));
  return (
    <View style={s.card} testID={testID}>
      {title ? <Text style={s.title}>{title}</Text> : null}
      {children}
    </View>
  );
}

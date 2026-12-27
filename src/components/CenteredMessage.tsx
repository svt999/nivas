import type { ReactNode } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

/** Full-screen message (loading, empty, no permission, error). */
export function CenteredMessage({
  title,
  body,
  loading,
  children,
}: {
  title?: string;
  body?: string;
  loading?: boolean;
  children?: ReactNode;
}) {
  const s = useStyles((t) => ({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: t.tokens.spacing.xl,
      gap: t.tokens.spacing.md,
    },
    title: { textAlign: 'center', color: t.tokens.colors.text },
    body: { textAlign: 'center', maxWidth: t.tokens.layout.maxWidth, color: t.tokens.colors.text },
  }));
  return (
    <View style={s.container} accessibilityLiveRegion="polite">
      {loading ? <ActivityIndicator size="large" accessibilityLabel="Loading" /> : null}
      {title ? (
        <Text variant="titleLarge" style={s.title}>
          {title}
        </Text>
      ) : null}
      {body ? (
        <Text variant="bodyLarge" style={s.body}>
          {body}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

import type { ReactNode } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';

import { useMessageLook } from '@/components/AppMessage';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

/** Full-screen message (loading, empty, no permission, error). */
export function CenteredMessage({
  title,
  body,
  loading,
  error,
  children,
}: {
  title?: string;
  body?: string;
  loading?: boolean;
  /** A load failure or no access: shown with the error icon and announced as an error. */
  error?: boolean;
  children?: ReactNode;
}) {
  const look = useMessageLook('error');
  const { size } = useAppTheme().tokens;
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
    <View
      style={s.container}
      role={error ? 'alert' : undefined}
      accessibilityLiveRegion={error ? 'assertive' : 'polite'}
    >
      {error ? (
        <View accessible accessibilityRole="image" accessibilityLabel={`${look.label}:`}>
          <Icon source={look.icon} size={size.iconTile} color={look.color} />
        </View>
      ) : null}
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

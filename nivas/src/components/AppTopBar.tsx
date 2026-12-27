import { View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

type Props = {
  apartment?: string;
  block?: string;
  flat?: string;
  month?: string;
  title?: string;
  greeting?: string;
  onBack?: () => void;
  onSwitchScope?: () => void;
};

/** Navy bar: where the user is (apartment, block, flat, month) and the screen title or greeting. */
export function AppTopBar({
  apartment,
  block,
  flat,
  month,
  title,
  greeting,
  onBack,
  onSwitchScope,
}: Props) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const s = useStyles((t) => ({
    bar: { backgroundColor: t.tokens.colors.navy },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      width: '100%',
      maxWidth: t.tokens.layout.maxWidth,
      alignSelf: 'center',
      paddingHorizontal: t.tokens.spacing.sm,
      paddingVertical: t.tokens.spacing.md,
      minHeight: t.tokens.touch.min + t.tokens.spacing.xl,
    },
    body: { flex: 1, paddingHorizontal: t.tokens.spacing.sm },
    action: { width: t.tokens.touch.min, height: t.tokens.touch.min },
    context: { ...t.tokens.type.secondary, color: t.tokens.colors.caption },
    title: { ...t.tokens.type.topBarTitle, color: t.tokens.colors.onPrimary, fontWeight: '600' },
  }));
  const context = [apartment, block, flat].filter(Boolean).join(' · ');
  const line = [context, month].filter(Boolean).join(' · ');

  return (
    <View style={[s.bar, { paddingTop: insets.top }]} testID="top-bar">
      <View style={s.row}>
        {onBack ? (
          <IconButton
            icon="arrow-left"
            iconColor={tokens.colors.onPrimary}
            size={tokens.size.icon}
            onPress={onBack}
            style={s.action}
            accessibilityLabel="Back"
          />
        ) : null}
        <View style={s.body}>
          {line ? (
            <Text style={s.context} testID="top-bar-context">
              {line}
            </Text>
          ) : null}
          <Text style={s.title} testID="top-bar-title">
            {greeting ?? title ?? 'Nivas'}
          </Text>
        </View>
        {onSwitchScope ? (
          <IconButton
            icon="swap-horizontal"
            iconColor={tokens.colors.onPrimary}
            size={tokens.size.icon}
            onPress={onSwitchScope}
            style={s.action}
            accessibilityLabel="Switch block or flat"
          />
        ) : null}
      </View>
    </View>
  );
}

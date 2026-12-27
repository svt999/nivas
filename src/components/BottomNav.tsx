import { Pressable, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

import { activeTab, tabsFor, type Role } from './navigation';
import { useKeyboardOpen } from './useKeyboardOpen';

type Props = {
  role: Role;
  blockId: string;
  pathname: string;
  onNavigate: (href: string) => void;
};

/** Bottom navigation: owners Home, Bills, Block, Profile; admins Home, Flats, Reports, Settings. */
export function BottomNav({ role, blockId, pathname, onNavigate }: Props) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const s = useStyles((t) => ({
    bar: {
      backgroundColor: t.tokens.colors.card,
      borderTopWidth: 1,
      borderTopColor: t.tokens.colors.line,
    },
    row: {
      flexDirection: 'row',
      width: '100%',
      maxWidth: t.tokens.layout.maxWidth,
      alignSelf: 'center',
      minHeight: t.tokens.size.bottomNav,
    },
    item: {
      flex: 1,
      minHeight: t.tokens.touch.min,
      alignItems: 'center',
      justifyContent: 'center',
      gap: t.tokens.spacing.xs,
    },
    label: { ...t.tokens.type.secondary },
  }));
  if (keyboardOpen) return null;
  const active = activeTab(role, pathname);

  return (
    <View
      style={[s.bar, { paddingBottom: insets.bottom }]}
      testID="bottom-nav"
      accessibilityRole="tablist"
    >
      <View style={s.row}>
        {tabsFor(role).map((tab) => {
          const on = active?.key === tab.key;
          const color = on ? tokens.colors.primary : tokens.colors.muted;
          return (
            <Pressable
              key={tab.key}
              style={s.item}
              onPress={() => onNavigate(tab.href(blockId))}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              testID={`tab-${tab.key}`}
            >
              <Icon source={tab.icon} size={tokens.size.icon} color={color} />
              <Text style={[s.label, { color, fontWeight: on ? '700' : '400' }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

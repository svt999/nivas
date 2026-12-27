import { Pressable, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

export type Tile = {
  key: string;
  icon: string;
  label: string;
  onPress: () => void;
  testID?: string;
};

/** Four quick actions in one row, each with an icon above a short label (prototype `.tiles`). */
export function QuickActionTiles({ tiles }: { tiles: Tile[] }) {
  const s = useStyles((t) => ({
    row: { flexDirection: 'row', gap: t.tokens.spacing.md },
    tile: {
      flex: 1,
      minHeight: t.tokens.size.tileMin,
      backgroundColor: t.tokens.colors.card,
      borderRadius: t.tokens.radius.card,
      alignItems: 'center',
      justifyContent: 'center',
      gap: t.tokens.spacing.xs,
      paddingVertical: t.tokens.spacing.sm,
      shadowColor: t.tokens.colors.navy,
      shadowOpacity: t.tokens.shadow.opacity,
      shadowRadius: t.tokens.shadow.radius,
      shadowOffset: { width: 0, height: t.tokens.shadow.offsetY },
      elevation: t.tokens.shadow.elevation,
    },
    label: { ...t.tokens.type.secondary, color: t.tokens.colors.muted, textAlign: 'center' },
  }));
  const theme = useAppTheme();
  return (
    <View style={s.row}>
      {tiles.map((tile) => (
        <Pressable
          key={tile.key}
          style={s.tile}
          onPress={tile.onPress}
          accessibilityRole="button"
          accessibilityLabel={tile.label}
          testID={tile.testID ?? `tile-${tile.key}`}
        >
          <Icon
            source={tile.icon}
            size={theme.tokens.size.icon}
            color={theme.tokens.colors.primary}
          />
          <Text style={s.label}>{tile.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

import { View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

import { monthLabel } from '../month';

type Props = { month: string; onPrevious: () => void; onNext: () => void };

/** Previous / next month control; the month is always the first day of the month. */
export function MonthPicker({ month, onPrevious, onNext }: Props) {
  const { tokens } = useAppTheme();
  const s = useStyles((t) => ({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    button: { width: t.tokens.touch.min, height: t.tokens.touch.min },
    label: { ...t.tokens.type.title, color: t.tokens.colors.text, fontWeight: '600' },
  }));
  return (
    <View style={s.row}>
      <IconButton
        icon="chevron-left"
        size={tokens.size.icon}
        iconColor={tokens.colors.primary}
        style={s.button}
        onPress={onPrevious}
        accessibilityLabel="Previous month"
        testID="month-previous"
      />
      <Text style={s.label} testID="month-label">
        {monthLabel(month)}
      </Text>
      <IconButton
        icon="chevron-right"
        size={tokens.size.icon}
        iconColor={tokens.colors.primary}
        style={s.button}
        onPress={onNext}
        accessibilityLabel="Next month"
        testID="month-next"
      />
    </View>
  );
}

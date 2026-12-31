import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

export type ChipTone = 'ok' | 'bad' | 'warn' | 'info' | 'neutral' | 'success' | 'warning';

/** Small read-only status label: green paid or active, orange pending, red rejected or overdue. Always has text. */
export function StatusChip({
  label,
  tone = 'neutral',
  testID,
}: {
  label: string;
  tone?: ChipTone;
  testID?: string;
}) {
  const { tokens } = useAppTheme();
  const c = tokens.colors;
  const s = useStyles((t) => ({
    chip: {
      alignSelf: 'flex-start',
      borderRadius: t.tokens.radius.chip,
      paddingHorizontal: t.tokens.spacing.md,
      paddingVertical: t.tokens.spacing.xs,
      marginRight: t.tokens.spacing.xs,
      marginTop: t.tokens.spacing.xs,
    },
    text: { ...t.tokens.type.secondary, fontWeight: '600' },
  }));
  const key = tone === 'success' ? 'ok' : tone === 'warning' ? 'warn' : tone;
  const palette = {
    ok: { bg: c.okBackground, fg: c.ok },
    bad: { bg: c.badBackground, fg: c.bad },
    warn: { bg: c.warnBackground, fg: c.warn },
    info: { bg: c.iconBackground, fg: c.text },
    neutral: { bg: c.line, fg: c.text },
  }[key];
  return (
    <View
      style={[s.chip, { backgroundColor: palette.bg }]}
      accessible
      accessibilityLabel={label}
      testID={testID}
    >
      <Text style={[s.text, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

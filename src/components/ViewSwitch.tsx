import { SegmentedButtons } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

export type ViewChoice = { value: string; label: string };

/**
 * Switches home between the admin screens and the user's own flat(s) (feature 013 US1).
 * `choices` is "Admin" plus one entry per owned flat ("My flat" when there is only one).
 */
export function ViewSwitch({
  choices,
  value,
  onChange,
}: {
  choices: ViewChoice[];
  value: string;
  onChange: (value: string) => void;
}) {
  const s = useStyles((t) => ({
    button: { minHeight: t.tokens.touch.min, justifyContent: 'center' as const },
    label: { ...t.tokens.type.label },
  }));
  return (
    <SegmentedButtons
      value={value}
      onValueChange={onChange}
      buttons={choices.map((c) => ({
        value: c.value,
        label: c.label,
        style: s.button,
        labelStyle: s.label,
        accessibilityLabel: `Show ${c.label}`,
        testID: `view-${c.value}`,
      }))}
    />
  );
}

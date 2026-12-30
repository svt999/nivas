import { RadioButton } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

export type Choice = { value: string; label: string };

/** A single-choice list of radio rows, each at least one tap target high. */
export function ChoiceList({
  choices,
  value,
  onChange,
  testID,
}: {
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
  testID?: string;
}) {
  const s = useStyles((t) => ({
    item: { minHeight: t.tokens.touch.min, paddingHorizontal: 0 },
    label: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));
  return (
    <RadioButton.Group value={value} onValueChange={onChange}>
      {choices.map((c) => (
        <RadioButton.Item
          key={c.value}
          value={c.value}
          label={c.label}
          style={s.item}
          labelStyle={s.label}
          testID={testID ? `${testID}-${c.value}` : undefined}
        />
      ))}
    </RadioButton.Group>
  );
}

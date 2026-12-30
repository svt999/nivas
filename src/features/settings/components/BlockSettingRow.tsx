import { View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { OutlinedButton } from '@/components/OutlinedButton';

import { StatusChip } from '@/components/StatusChip';
import { useStyles } from '@/theme/useAppTheme';

type Props = {
  settingKey: string;
  label: string;
  value: string;
  /** null hides the source chip (owners). */
  overridden: boolean | null;
  onEdit?: () => void;
  onUseApartmentValue?: () => void;
  busy?: boolean;
};

/** One block setting: effective value, where it comes from, and the admin actions (FR-022). */
export function BlockSettingRow({
  settingKey,
  label,
  value,
  overridden,
  onEdit,
  onUseApartmentValue,
  busy,
}: Props) {
  const styles = useStyles((t) => ({
    row: { paddingVertical: t.tokens.spacing.md },
    value: { marginTop: t.tokens.spacing.xs },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: t.tokens.spacing.sm,
      marginTop: t.tokens.spacing.sm,
    },
    button: { minHeight: t.tokens.touch.min },
  }));
  return (
    <View style={styles.row} testID={`setting-${settingKey}`}>
      <Text variant="titleMedium">{label}</Text>
      <Text variant="headlineSmall" style={styles.value} testID={`value-${settingKey}`}>
        {value}
      </Text>
      {overridden === null ? null : overridden ? (
        <StatusChip label="Overridden" tone="info" testID={`source-${settingKey}`} />
      ) : (
        <StatusChip label="From apartment" testID={`source-${settingKey}`} />
      )}
      {onEdit || (overridden && onUseApartmentValue) ? (
        <View style={styles.actions}>
          {onEdit ? (
            <OutlinedButton
              onPress={onEdit}
              disabled={busy}
              accessibilityLabel={`Change ${label}`}
              testID={`edit-${settingKey}`}
            >
              Change
            </OutlinedButton>
          ) : null}
          {overridden && onUseApartmentValue ? (
            <Button
              mode="text"
              onPress={onUseApartmentValue}
              disabled={busy}
              contentStyle={styles.button}
              accessibilityLabel={`Use apartment value for ${label}`}
              testID={`inherit-${settingKey}`}
            >
              Use apartment value
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

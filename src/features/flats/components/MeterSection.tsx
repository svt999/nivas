import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { HelperText, Text } from 'react-native-paper';

import { BigButton } from '@/components/BigButton';
import { FormField } from '@/components/FormField';
import { userMessage } from '@/lib/errors';
import { maxReading, padReading } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { meterSchema, type MeterValues } from '../schemas';

type Props = {
  digits: number;
  startingReading: number;
  locked: boolean;
  onSave: (values: MeterValues) => Promise<unknown>;
  saving?: boolean;
};

/**
 * A flat's water meter (US5). Editable until the first reading is recorded; after that the
 * values are shown read-only with the reason (FR-027).
 */
export function MeterSection({ digits, startingReading, locked, onSave, saving }: Props) {
  const styles = useStyles((t) => ({ text: { ...t.tokens.type.body } }));
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const initial: MeterValues = {
    meterDigits: String(digits),
    startingReading: padReading(startingReading, digits),
  };
  const { control, handleSubmit, reset, formState } = useForm<MeterValues>({
    resolver: zodResolver(meterSchema),
    defaultValues: initial,
  });
  const typedDigits = useWatch({ control, name: 'meterDigits' });
  const hintDigits = /^[4-8]$/.test(typedDigits.trim()) ? Number(typedDigits.trim()) : null;

  useEffect(() => {
    reset({ meterDigits: String(digits), startingReading: padReading(startingReading, digits) });
  }, [digits, startingReading, reset]);

  if (locked) {
    return (
      <View testID="meter-locked">
        <Text variant="bodyLarge" testID="meter-summary">
          {digits}-digit meter, starting reading {padReading(startingReading, digits)} litres
        </Text>
        <HelperText type="info" visible style={styles.text}>
          This meter already has readings, so its digits and starting reading can&apos;t be changed.
          Record a meter replacement instead.
        </HelperText>
      </View>
    );
  }

  const save = handleSubmit(async (values) => {
    setMessage(null);
    try {
      await onSave(values);
      setMessage({ text: 'Meter saved.', error: false });
    } catch (e) {
      setMessage({ text: userMessage(e), error: true });
    }
  });

  return (
    <View>
      <FormField
        control={control}
        name="meterDigits"
        label="Meter digits"
        keyboardType="number-pad"
        maxLength={1}
        hint="Between 4 and 8, as shown on the meter."
      />
      <FormField
        control={control}
        name="startingReading"
        label="Starting reading (litres)"
        keyboardType="number-pad"
        maxLength={8}
        hint={
          hintDigits
            ? `Up to ${maxReading(hintDigits)} for a ${hintDigits}-digit meter.`
            : undefined
        }
      />
      <BigButton
        mode="outlined"
        onPress={() => void save()}
        loading={saving}
        disabled={!formState.isDirty || saving}
        testID="save-meter"
      >
        Save meter
      </BigButton>
      {message ? (
        <HelperText
          type={message.error ? 'error' : 'info'}
          visible
          style={styles.text}
          testID="meter-message"
        >
          {message.text}
        </HelperText>
      ) : null}
    </View>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { Chip, Text } from 'react-native-paper';

import { FieldMessage } from '@/components/FieldMessage';
import { AppMessage } from '@/components/AppMessage';
import { DateField } from '@/components/DateField';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useStyles } from '@/theme/useAppTheme';

import { amcFormSchema, type AmcFormValues } from '../schemas';

type Props = {
  defaults: AmcFormValues;
  onSubmit: (values: AmcFormValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
  submitLabel?: string;
};

const TYPES = [
  { value: 'lift', label: 'Lift', icon: 'elevator' },
  { value: 'generator', label: 'Generator', icon: 'engine' },
] as const;

/** Add or edit a lift or generator contract. The end date is pre-filled one year after the start. */
export function AmcForm({
  defaults,
  onSubmit,
  submitting,
  serverError,
  submitLabel = 'Save contract',
}: Props) {
  const { control, handleSubmit: submitForm } = useForm<AmcFormValues>({
    resolver: zodResolver(amcFormSchema),
    defaultValues: defaults,
  });
  const handleSubmit = useFormSubmit(submitForm);
  const s = useStyles((t) => ({
    label: {
      ...t.tokens.type.body,
      color: t.tokens.colors.text,
      marginBottom: t.tokens.spacing.sm,
    },
    chips: { flexDirection: 'row', gap: t.tokens.spacing.sm, marginBottom: t.tokens.spacing.sm },
    chip: { minHeight: t.tokens.touch.min, justifyContent: 'center' },
  }));

  return (
    <View>
      <Text style={s.label}>Contract for</Text>
      <Controller
        control={control}
        name="amcType"
        render={({ field: { value, onChange }, fieldState: { error } }) => (
          <View>
            <View style={s.chips} accessibilityRole="radiogroup">
              {TYPES.map((t) => (
                <Chip
                  key={t.value}
                  icon={t.icon}
                  selected={value === t.value}
                  showSelectedOverlay
                  onPress={() => onChange(t.value)}
                  style={s.chip}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: value === t.value }}
                  testID={`type-${t.value}`}
                >
                  {t.label}
                </Chip>
              ))}
            </View>
            <FieldMessage error={error?.message} testID="error-amcType" />
          </View>
        )}
      />
      <FormField control={control} name="vendor" label="Vendor" maxLength={100} />
      <DateField control={control} name="startDate" label="Start date" />
      <DateField
        control={control}
        name="endDate"
        label="End date"
        hint="Usually one year after the start. Must be after the start date."
      />
      <FormField
        control={control}
        name="amount"
        label="Contract amount"
        prefix="₹"
        keyboardType="decimal-pad"
        maxLength={15}
      />
      <FormField control={control} name="note" label="Note (optional)" maxLength={500} />

      <AppMessage type="error" text={serverError} testID="server-error" />
      <PrimaryButton
        onPress={() => void handleSubmit((values) => onSubmit(values))()}
        loading={submitting}
        disabled={submitting}
        testID="save"
      >
        {submitLabel}
      </PrimaryButton>
    </View>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { FormError } from '@/components/FormError';
import { DateField } from '@/components/DateField';
import { FormField } from '@/components/FormField';
import { PrimaryButton } from '@/components/PrimaryButton';

import { deliveryFormSchema, type DeliveryFormValues } from '../schemas';

type Props = {
  month: string;
  /** Pre-filled values (rate and capacity from the last entry or the block defaults). */
  defaults: { date: string; rate: string; capacityKl: string };
  onSubmit: (values: DeliveryFormValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Add-delivery form on one screen: a typical entry only needs the tanker count and vendor. */
export function DeliveryForm({ month, defaults, onSubmit, submitting, serverError }: Props) {
  const schema = useMemo(() => deliveryFormSchema(month), [month]);
  const { control, handleSubmit, setValue, getFieldState } = useForm<DeliveryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      date: defaults.date,
      tankerCount: '',
      rate: defaults.rate,
      capacityKl: defaults.capacityKl,
      vendor: '',
      note: '',
    },
  });

  // Pre-fill may load after mount; never overwrite something the admin already typed.
  useEffect(() => {
    if (!getFieldState('rate').isDirty) setValue('rate', defaults.rate);
    if (!getFieldState('capacityKl').isDirty) setValue('capacityKl', defaults.capacityKl);
  }, [defaults.rate, defaults.capacityKl, getFieldState, setValue]);

  return (
    <View>
      <FormField
        control={control}
        name="tankerCount"
        label="Number of tankers"
        keyboardType="number-pad"
        maxLength={7}
      />
      <FormField control={control} name="vendor" label="Vendor" maxLength={100} />
      <FormField
        control={control}
        name="rate"
        label="Rate per tanker"
        prefix="₹"
        hint="Pre-filled. Change it if this delivery cost something different."
        keyboardType="decimal-pad"
        maxLength={15}
      />
      <FormField
        control={control}
        name="capacityKl"
        label="Capacity per tanker (KL)"
        hint="Pre-filled. Change it if a smaller or larger tanker came."
        keyboardType="decimal-pad"
        maxLength={6}
      />
      <DateField
        control={control}
        name="date"
        label="Delivery date"
        month={month}
        hint="Pick a day in the selected month."
      />
      <FormField control={control} name="note" label="Note (optional)" maxLength={500} />

      <FormError message={serverError} />
      <PrimaryButton
        onPress={() => void handleSubmit((values) => onSubmit(values))()}
        loading={submitting}
        disabled={submitting}
        testID="save"
      >
        Save delivery
      </PrimaryButton>
    </View>
  );
}

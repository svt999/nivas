import type { Control } from 'react-hook-form';

import { FormField } from '@/components/FormField';

import type { SettingKey, SettingsFormValues } from '../schemas';

type Props = {
  control: Control<SettingsFormValues>;
  /** Extra help under each field (e.g. "Not set" or the apartment value). */
  hints?: Partial<Record<SettingKey, string>>;
  disabled?: boolean;
};

/** The five settings as large inputs with ₹ / KL affixes and numeric keyboards. */
export function SettingsFields({ control, hints = {}, disabled }: Props) {
  return (
    <>
      <FormField
        control={control}
        name="fixedMaintenance"
        label="Fixed monthly maintenance"
        prefix="₹"
        keyboardType="decimal-pad"
        hint={hints.fixed_maintenance}
        disabled={disabled}
      />
      <FormField
        control={control}
        name="tankerCapacityKl"
        label="Tanker capacity"
        suffix="KL"
        keyboardType="decimal-pad"
        hint={hints.tanker_capacity}
        disabled={disabled}
      />
      <FormField
        control={control}
        name="tankerRate"
        label="Tanker rate (per tanker)"
        prefix="₹"
        keyboardType="decimal-pad"
        placeholder="Not set"
        hint={hints.tanker_rate}
        disabled={disabled}
      />
      <FormField
        control={control}
        name="meterDigits"
        label="Meter digits"
        keyboardType="number-pad"
        maxLength={1}
        hint={hints.meter_digits}
        disabled={disabled}
      />
      <FormField
        control={control}
        name="billingDay"
        label="Billing day of the month"
        keyboardType="number-pad"
        maxLength={2}
        hint={hints.billing_day}
        disabled={disabled}
      />
    </>
  );
}

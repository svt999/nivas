import { ChoiceList } from '@/features/platform/components/ChoiceList';

import type { PayerSetting } from './schemas';

export const PAYER_LABELS: Record<PayerSetting, string> = {
  tenant: 'Tenant pays all',
  owner: 'Owner pays all',
  split: 'Split: tenant pays water, owner pays maintenance',
};

const CHOICES = (Object.keys(PAYER_LABELS) as PayerSetting[]).map((value) => ({
  value,
  label: PAYER_LABELS[value],
}));

/** The three payer settings of a rented flat, also used to change the payer of one bill. */
export function PayerChoice({
  value,
  onChange,
  only,
  testID = 'payer',
}: {
  value: PayerSetting;
  onChange: (value: PayerSetting) => void;
  /** Limits the choices, for example to the owner after a tenancy has ended. */
  only?: PayerSetting[];
  testID?: string;
}) {
  return (
    <ChoiceList
      value={value}
      onChange={(v) => onChange(v as PayerSetting)}
      choices={only ? CHOICES.filter((c) => only.includes(c.value)) : CHOICES}
      testID={testID}
    />
  );
}

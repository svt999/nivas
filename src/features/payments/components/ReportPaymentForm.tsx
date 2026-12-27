import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { FormError } from '@/components/FormError';
import { FormField } from '@/components/FormField';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { PickedPhoto } from '@/lib/photos';

import { reportPaymentSchema, type ReportPaymentValues } from '../schemas';

import { PhotoPicker } from './PhotoPicker';

type Props = {
  defaults: ReportPaymentValues;
  today: string;
  onSubmit: (values: ReportPaymentValues, screenshot: PickedPhoto | null) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
  /** True after the screenshot upload failed: offer to submit without it. */
  uploadFailed?: boolean;
};

/** "I have paid": amount, payment date, 12-digit UPI reference and an optional screenshot. */
export function ReportPaymentForm({
  defaults,
  today,
  onSubmit,
  submitting,
  serverError,
  uploadFailed,
}: Props) {
  const schema = useMemo(() => reportPaymentSchema(today), [today]);
  const { control, handleSubmit } = useForm<ReportPaymentValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const [screenshot, setScreenshot] = useState<PickedPhoto | null>(null);

  const submit = (withShot: boolean) =>
    void handleSubmit((v) => onSubmit(v, withShot ? screenshot : null))();

  return (
    <View>
      <FormField
        control={control}
        name="amount"
        label="Amount paid"
        prefix="₹"
        keyboardType="decimal-pad"
        maxLength={15}
      />
      <FormField
        control={control}
        name="paidOn"
        label="Date paid"
        hint="YYYY-MM-DD."
        maxLength={10}
      />
      <FormField
        control={control}
        name="upiRef"
        label="UPI transaction reference"
        hint="12 digits, shown in your UPI app as UTR or reference number."
        keyboardType="number-pad"
        maxLength={12}
      />
      <PhotoPicker
        label="Payment screenshot (optional)"
        previewUri={screenshot?.uri ?? null}
        onPicked={setScreenshot}
        onRemove={() => setScreenshot(null)}
        testID="screenshot"
      />
      <FormError message={serverError} />
      <PrimaryButton
        onPress={() => submit(true)}
        loading={submitting}
        disabled={submitting}
        testID="submit-payment"
      >
        Submit
      </PrimaryButton>
      {uploadFailed && screenshot ? (
        <OutlinedButton
          onPress={() => submit(false)}
          disabled={submitting}
          testID="submit-without-shot"
        >
          Submit without screenshot
        </OutlinedButton>
      ) : null}
    </View>
  );
}

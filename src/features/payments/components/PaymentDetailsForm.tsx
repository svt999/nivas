import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { PickedPhoto } from '@/lib/photos';

import type { SaveDetailsInput } from '../api';
import { paymentDetailsSchema, type PaymentDetailsValues } from '../schemas';

import { PhotoPicker } from './PhotoPicker';

type Props = {
  defaults: PaymentDetailsValues;
  existingQr?: { path: string; url: string | null } | null;
  onSubmit: (input: SaveDetailsInput) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
  /** True after the QR upload failed: offer to save without the new image. */
  uploadFailed?: boolean;
};

/** Admin form: bank account, IFSC, UPI ID and the UPI QR image owners see on their bill. */
export function PaymentDetailsForm({
  defaults,
  existingQr,
  onSubmit,
  submitting,
  serverError,
  uploadFailed,
}: Props) {
  const { control, handleSubmit: submitForm } = useForm<PaymentDetailsValues>({
    resolver: zodResolver(paymentDetailsSchema),
    defaultValues: defaults,
  });
  const handleSubmit = useFormSubmit(submitForm);
  const [qr, setQr] = useState<PickedPhoto | null>(null);
  const [keepExisting, setKeepExisting] = useState(!!existingQr);

  const previewUri = qr?.uri ?? (keepExisting ? (existingQr?.url ?? null) : null);
  const keptQrPath = keepExisting ? (existingQr?.path ?? null) : null;

  const submit = (withNewQr: boolean) =>
    void handleSubmit((values) => onSubmit({ values, qr: withNewQr ? qr : null, keptQrPath }))();

  return (
    <View>
      <FormField control={control} name="accountName" label="Account name" maxLength={100} />
      <FormField control={control} name="bankName" label="Bank name" maxLength={100} />
      <FormField
        control={control}
        name="accountNumber"
        label="Account number"
        keyboardType="number-pad"
        maxLength={18}
      />
      <FormField
        control={control}
        name="ifsc"
        label="IFSC"
        hint="11 characters, for example SBIN0001234."
        autoCapitalize="characters"
        maxLength={11}
      />
      <FormField
        control={control}
        name="upiId"
        label="UPI ID"
        hint="For example blocka@sbi."
        autoCapitalize="none"
        keyboardType="email-address"
        maxLength={100}
      />
      <FormField
        control={control}
        name="paymentMobile"
        label="Payment mobile number (optional)"
        hint="For paying to a phone number in UPI apps. 10 digits, starting with 6, 7, 8 or 9."
        keyboardType="number-pad"
        autoComplete="tel"
        maxLength={10}
      />
      <PhotoPicker
        label="UPI QR code (optional)"
        previewUri={previewUri}
        onPicked={setQr}
        onRemove={() => {
          setQr(null);
          setKeepExisting(false);
        }}
        testID="qr"
      />
      <AppMessage type="error" text={serverError} testID="server-error" />
      <PrimaryButton
        onPress={() => submit(true)}
        loading={submitting}
        disabled={submitting}
        testID="save-details"
      >
        Save payment details
      </PrimaryButton>
      {uploadFailed && qr ? (
        <OutlinedButton
          onPress={() => submit(false)}
          disabled={submitting}
          testID="save-without-qr"
        >
          Save without the new QR
        </OutlinedButton>
      ) : null}
    </View>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { DetailCard } from '@/components/DetailCard';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { PrimaryButton } from '@/components/PrimaryButton';
import { supabase } from '@/lib/supabase';

const schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'The two passwords do not match.',
  });
type Form = z.infer<typeof schema>;

/** Lets a signed-in user set or change a password so later sign-ins are quick. */
export function SetPasswordCard() {
  const {
    control,
    handleSubmit: submitForm,
    reset,
    formState,
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });
  const handleSubmit = useFormSubmit(submitForm);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async ({ password }) => {
    setMessage(null);
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password });
    if (e) {
      setError("We couldn't save your password. Try a different one.");
      return;
    }
    reset();
    setMessage('Password saved. You can now sign in with it.');
  });

  return (
    <DetailCard title="Sign-in password">
      <FormField
        control={control}
        name="password"
        label="New password"
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
      />
      <FormField
        control={control}
        name="confirm"
        label="Confirm password"
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
      />
      <AppMessage
        type={error ? 'error' : 'success'}
        text={error ?? message}
        testID="password-message"
      />
      <PrimaryButton
        onPress={() => void onSubmit()}
        loading={formState.isSubmitting}
        testID="save-password"
      >
        Save password
      </PrimaryButton>
    </DetailCard>
  );
}

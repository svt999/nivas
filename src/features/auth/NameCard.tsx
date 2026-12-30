import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { DetailCard } from '@/components/DetailCard';
import { FormError } from '@/components/FormError';
import { FormField } from '@/components/FormField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { supabase } from '@/lib/supabase';

import { useAuth } from './AuthProvider';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'Use at most 80 characters.'),
});
type Form = z.infer<typeof schema>;

/** Saves the person's full name, shown in greetings and in change history. */
export function NameCard() {
  const { name } = useAuth();
  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    values: { name: name ?? '' },
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async ({ name: next }) => {
    setMessage(null);
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ data: { full_name: next } });
    if (e) setError("We couldn't save your name. Please try again.");
    else setMessage('Name saved.');
  });

  return (
    <DetailCard title="Your name">
      <FormField
        control={control}
        name="name"
        label="Full name"
        autoComplete="name"
        maxLength={80}
      />
      <FormError message={error ?? message} testID="name-message" />
      <PrimaryButton
        onPress={() => void onSubmit()}
        loading={formState.isSubmitting}
        testID="save-name"
      >
        Save name
      </PrimaryButton>
    </DetailCard>
  );
}

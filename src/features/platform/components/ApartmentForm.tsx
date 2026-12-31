import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';

import { apartmentFormSchema, type ApartmentFormValues } from '../schemas';

type Props = {
  onSubmit: (values: ApartmentFormValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Add-apartment form on one screen: name, address and the apartment admin's email. */
export function ApartmentForm({ onSubmit, submitting, serverError }: Props) {
  const { control, handleSubmit: submitForm } = useForm<ApartmentFormValues>({
    resolver: zodResolver(apartmentFormSchema),
    defaultValues: { name: '', address: '', adminEmail: '' },
  });
  const handleSubmit = useFormSubmit(submitForm);

  return (
    <View>
      <FormField control={control} name="name" label="Apartment name" maxLength={120} />
      <FormField control={control} name="address" label="Address" autoComplete="street-address" />
      <FormField
        control={control}
        name="adminEmail"
        label="Apartment admin email (optional)"
        hint="We email them an invitation. You can also assign an admin later."
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <AppMessage type="error" text={serverError} testID="server-error" />
      <BigButton
        onPress={() => void handleSubmit((values) => onSubmit(values))()}
        loading={submitting}
        disabled={submitting}
        testID="save"
      >
        Save apartment
      </BigButton>
    </View>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { BigButton } from '@/components/BigButton';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { useStyles } from '@/theme/useAppTheme';

import { flatFormSchema, type FlatFormValues } from '../schemas';

export type FlatFormAction = 'save' | 'save-invite';

type Props = {
  defaultDigits: number;
  onSubmit: (values: FlatFormValues, action: FlatFormAction) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
  /** Show "Save & invite" (US2). */
  allowInvite?: boolean;
};

/** Add-flat form on one screen (Principle II): owner details and the water meter. */
export function FlatForm({ defaultDigits, onSubmit, submitting, serverError, allowInvite }: Props) {
  const styles = useStyles((t) => ({
    section: { marginTop: t.tokens.spacing.md, marginBottom: t.tokens.spacing.sm },
  }));
  const {
    control,
    handleSubmit: submitForm,
    setValue,
    getFieldState,
  } = useForm<FlatFormValues>({
    resolver: zodResolver(flatFormSchema),
    defaultValues: {
      flatNumber: '',
      ownerName: '',
      email: '',
      mobile: '',
      meterDigits: String(defaultDigits),
      startingReading: '',
    },
  });
  const handleSubmit = useFormSubmit(submitForm);

  // Block default may load after the form mounts; only fill it if the admin hasn't typed one.
  useEffect(() => {
    if (!getFieldState('meterDigits').isDirty) setValue('meterDigits', String(defaultDigits));
  }, [defaultDigits, getFieldState, setValue]);

  const email = useWatch({ control, name: 'email' });
  const submit = (action: FlatFormAction) => handleSubmit((values) => onSubmit(values, action));

  return (
    <View>
      <Text variant="titleMedium" style={styles.section}>
        Flat and owner
      </Text>
      <FormField
        control={control}
        name="flatNumber"
        label="Flat number"
        autoCapitalize="characters"
        maxLength={20}
      />
      <FormField
        control={control}
        name="ownerName"
        label="Owner name"
        autoCapitalize="words"
        maxLength={100}
      />
      <FormField
        control={control}
        name="email"
        label="Owner email (optional)"
        hint="Needed to invite the owner to the app."
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <FormField
        control={control}
        name="mobile"
        label="Owner mobile (optional)"
        keyboardType="phone-pad"
        autoComplete="tel"
      />

      <Text variant="titleMedium" style={styles.section}>
        Water meter
      </Text>
      <FormField
        control={control}
        name="meterDigits"
        label="Meter digits"
        hint="How many digits the meter shows (4 to 8)."
        keyboardType="number-pad"
        maxLength={1}
      />
      <FormField
        control={control}
        name="startingReading"
        label="Starting reading (litres)"
        hint="Type it exactly as the meter shows, e.g. 01234."
        keyboardType="number-pad"
        maxLength={8}
      />

      <AppMessage type="error" text={serverError} testID="server-error" />

      {allowInvite ? (
        <BigButton
          onPress={() => void submit('save-invite')()}
          loading={submitting}
          disabled={submitting || !email?.trim()}
          testID="save-invite"
        >
          Save & invite owner
        </BigButton>
      ) : null}
      <BigButton
        mode={allowInvite ? 'outlined' : 'contained'}
        onPress={() => void submit('save')()}
        loading={submitting && !allowInvite}
        disabled={submitting}
        testID="save"
      >
        Save
      </BigButton>
    </View>
  );
}

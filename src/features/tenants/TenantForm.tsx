import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Text } from 'react-native-paper';

import { FieldMessage } from '@/components/FieldMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit, useMessages } from '@/components/MessageProvider';
import { PrimaryButton } from '@/components/PrimaryButton';
import { errorField, userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import type { FlatTenancy } from './api';
import { PayerChoice } from './PayerChoice';
import { emptyTenantForm, tenantSchema, type TenantFormValues } from './schemas';

const toForm = (t: FlatTenancy): TenantFormValues => ({
  name: t.tenant_name,
  email: t.email ?? '',
  mobile: t.mobile ?? '',
  payer: t.payer_setting,
});

type Props = {
  tenancy: FlatTenancy | null;
  busy: boolean;
  /** Saves, then invites when asked. A rejected promise is shown as an error here. */
  onSave: (values: TenantFormValues, invite: boolean) => Promise<void>;
};

/** Tenant's name, email, mobile and who pays the bill. */
export function TenantForm({ tenancy, busy, onSave }: Props) {
  const { show } = useMessages();
  const { control, handleSubmit, reset, setError, formState } = useForm<TenantFormValues>({
    resolver: zodResolver(tenantSchema),
    defaultValues: tenancy ? toForm(tenancy) : emptyTenantForm,
  });
  useEffect(() => {
    if (tenancy) reset(toForm(tenancy));
  }, [tenancy, reset]);
  const s = useStyles((t) => ({
    label: { ...t.tokens.type.label, color: t.tokens.colors.text },
  }));

  const joined = tenancy?.invitation_status === 'joined';
  const email = useWatch({ control, name: 'email' }).trim().toLowerCase();
  // A tenant who already has an invitation for this address gets a new one with "Resend".
  const invite =
    email !== '' &&
    !joined &&
    (!tenancy || email !== tenancy.email || tenancy.invitation_status === 'not_invited');

  const submit = useFormSubmit(handleSubmit)(async (values) => {
    try {
      await onSave(values, invite);
    } catch (e) {
      const text = userMessage(e);
      const field = errorField(e);
      if (field) setError(field as keyof TenantFormValues, { message: text });
      show({ type: 'error', text });
    }
  });

  return (
    <>
      <FormField
        control={control}
        name="name"
        label="Tenant's name"
        autoCapitalize="words"
        maxLength={100}
      />
      <FormField
        control={control}
        name="email"
        label="Tenant's email (optional)"
        hint={
          joined
            ? 'The tenant has joined, so the email stays the same.'
            : 'Needed to invite the tenant to the app.'
        }
        keyboardType="email-address"
        autoCapitalize="none"
        disabled={joined}
      />
      <FormField
        control={control}
        name="mobile"
        label="Tenant's mobile (optional)"
        keyboardType="phone-pad"
      />
      <Text style={s.label}>Who pays the bill?</Text>
      <Controller
        control={control}
        name="payer"
        render={({ field, fieldState }) => (
          <>
            <PayerChoice value={field.value} onChange={field.onChange} testID="tenant-payer" />
            <FieldMessage
              error={fieldState.error?.message}
              hint="A change applies to bills made from now on."
              testID="error-payer"
            />
          </>
        )}
      />
      <PrimaryButton
        onPress={() => void submit()}
        loading={busy}
        disabled={busy || (!!tenancy && !formState.isDirty && !invite)}
        testID="tenant-save"
      >
        {invite ? 'Save and invite' : 'Save'}
      </PrimaryButton>
    </>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, Text } from 'react-native-paper';
import { z } from 'zod';

import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import type { ShownMessage } from '@/components/MessageProvider';
import { FormField } from '@/components/FormField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import { useAssignApartmentAdmin, type ApartmentRow } from '../api';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});
type Form = z.input<typeof schema>;

type Props = {
  apartment: ApartmentRow;
  onClose: () => void;
  onToggleStatus: () => void;
};

/** Super admin manages one apartment: see its admin, invite or change the admin, suspend. */
export function ManageApartmentDialog({ apartment, onClose, onToggleStatus }: Props) {
  const assign = useAssignApartmentAdmin(apartment.id);
  const { control, handleSubmit, reset } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });
  const [message, setMessage] = useState<ShownMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = useStyles((t) => ({
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    gap: { marginTop: t.tokens.spacing.md },
  }));

  const submit = handleSubmit(async ({ email }) => {
    setMessage(null);
    setError(null);
    try {
      const { emailSent } = await assign.mutateAsync(schema.parse({ email }).email);
      reset();
      setMessage(
        emailSent
          ? { type: 'success', text: 'Invitation sent.' }
          : {
              type: 'warning',
              text: 'Invitation saved, but the email could not be sent. They can still sign in with that email to join.',
            },
      );
    } catch (e) {
      setError(userMessage(e));
    }
  });

  const adminLine = apartment.admin_email
    ? `Admin: ${apartment.admin_email}`
    : apartment.pending_admin_email
      ? `Invitation pending: ${apartment.pending_admin_email}`
      : 'No admin yet';

  return (
    <>
      <Dialog.Title>{apartment.name}</Dialog.Title>
      <Dialog.Content>
        <Text style={s.body} testID="admin-line">
          {adminLine}
        </Text>
        {apartment.admin_email && apartment.pending_admin_email ? (
          <Text style={s.body}>Invitation pending: {apartment.pending_admin_email}</Text>
        ) : null}
        <Text style={[s.body, s.gap]}>
          {apartment.admin_email || apartment.pending_admin_email
            ? 'Invite a different admin'
            : 'Invite an admin'}
        </Text>
        <FormField
          control={control}
          name="email"
          label="Admin email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <AppMessage
          type={message?.type ?? 'error'}
          text={error ?? message?.text}
          testID="invite-message"
        />
        <PrimaryButton
          onPress={() => void submit()}
          loading={assign.isPending}
          disabled={assign.isPending}
          testID="invite-admin"
        >
          Send invitation
        </PrimaryButton>
      </Dialog.Content>
      <Dialog.Actions>
        <DialogButton onPress={onToggleStatus} testID="toggle-status">
          {apartment.status === 'active' ? 'Suspend' : 'Reactivate'}
        </DialogButton>
        <DialogButton onPress={onClose} testID="manage-close">
          Close
        </DialogButton>
      </Dialog.Actions>
    </>
  );
}

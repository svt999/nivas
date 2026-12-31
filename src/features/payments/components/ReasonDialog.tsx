import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, Portal } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';

import { reasonSchema, type ReasonValues } from '../schemas';

type Props = {
  visible: boolean;
  title: string;
  confirmLabel: string;
  onDismiss: () => void;
  onConfirm: (values: ReasonValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Reject or undo: a reason is required so the owner knows what to fix. */
export function ReasonDialog({
  visible,
  title,
  confirmLabel,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const { control, handleSubmit, reset } = useForm<ReasonValues>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { reason: '' },
  });
  useEffect(() => {
    if (visible) reset({ reason: '' });
  }, [visible, reset]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="reason-dialog">
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          <FormField
            control={control}
            name="reason"
            label="Reason"
            hint="The owner sees this."
            maxLength={300}
          />
          <AppMessage type="error" text={serverError} testID="server-error" />
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => void handleSubmit((v) => onConfirm(v))()}
            loading={submitting}
            disabled={submitting}
            testID="confirm-reason"
          >
            {confirmLabel}
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

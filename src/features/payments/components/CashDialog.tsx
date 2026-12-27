import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, Portal } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { FormError } from '@/components/FormError';
import { FormField } from '@/components/FormField';

import { cashSchema, type CashValues } from '../schemas';

type Props = {
  visible: boolean;
  flatNumber: string;
  /** Amount due as a rupee string, pre-filled. */
  dueRupees: string;
  today: string;
  onDismiss: () => void;
  onConfirm: (values: CashValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Admin records cash received for a bill; it counts as verified straight away. */
export function CashDialog({
  visible,
  flatNumber,
  dueRupees,
  today,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const schema = useMemo(() => cashSchema(today), [today]);
  const { control, handleSubmit, reset } = useForm<CashValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: dueRupees, paidOn: today, note: '' },
  });
  useEffect(() => {
    if (visible) reset({ amount: dueRupees, paidOn: today, note: '' });
  }, [visible, dueRupees, today, reset]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="cash-dialog">
        <Dialog.Title>Record cash · {flatNumber}</Dialog.Title>
        <Dialog.ScrollArea>
          <FormField
            control={control}
            name="amount"
            label="Amount received"
            prefix="₹"
            keyboardType="decimal-pad"
            maxLength={15}
          />
          <FormField
            control={control}
            name="paidOn"
            label="Date received"
            hint="YYYY-MM-DD."
            maxLength={10}
          />
          <FormField control={control} name="note" label="Note (optional)" maxLength={500} />
          <FormError message={serverError} />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => void handleSubmit((v) => onConfirm(v))()}
            loading={submitting}
            disabled={submitting}
            testID="confirm-cash"
          >
            Record cash
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

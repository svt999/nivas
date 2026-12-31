import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Dialog, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { DateField } from '@/components/DateField';
import { useStyles } from '@/theme/useAppTheme';

import { markPaidSchema, type MarkPaidValues } from '../schemas';
import { isLatePayment, oneYearTermFrom, shortDate } from '../term';

type Props = {
  visible: boolean;
  contract: { start_date: string; end_date: string };
  today: string;
  onDismiss: () => void;
  onConfirm: (values: MarkPaidValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/**
 * Mark a contract paid in full. The payment date is separate from the contract term. When it falls
 * after the term has ended (a late renewal), a new one-year term starting on the payment date is
 * pre-filled and can be changed before saving (FR-007a).
 */
export function MarkPaidDialog({
  visible,
  contract,
  today,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const { control, handleSubmit, setValue, getFieldState, reset } = useForm<MarkPaidValues>({
    resolver: zodResolver(markPaidSchema),
    defaultValues: { paidOn: today, startDate: contract.start_date, endDate: contract.end_date },
  });
  const paidOn = useWatch({ control, name: 'paidOn' });
  const late = isLatePayment(paidOn.trim(), contract.end_date);
  const s = useStyles((t) => ({
    body: { ...t.tokens.type.body, color: t.tokens.colors.text, marginBottom: t.tokens.spacing.sm },
  }));

  useEffect(() => {
    if (visible) {
      reset({ paidOn: today, startDate: contract.start_date, endDate: contract.end_date });
    }
  }, [visible, today, contract.start_date, contract.end_date, reset]);

  // Follow the payment date with the pre-filled term until the admin edits the term themselves.
  useEffect(() => {
    if (getFieldState('startDate').isDirty || getFieldState('endDate').isDirty) return;
    const term = late
      ? oneYearTermFrom(paidOn.trim())
      : { start: contract.start_date, end: contract.end_date };
    setValue('startDate', term.start);
    setValue('endDate', term.end);
  }, [late, paidOn, contract.start_date, contract.end_date, getFieldState, setValue]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="mark-paid-dialog">
        <Dialog.Title>Mark as paid</Dialog.Title>
        <Dialog.ScrollArea>
          <DateField
            control={control}
            name="paidOn"
            label="Payment date"
            hint="The amount counts as spending in this month."
          />
          {late ? (
            <>
              <Text style={s.body} testID="late-note">
                The contract ended on {shortDate(contract.end_date)}, before this payment. The new
                term starts on the payment date. Change it if the vendor agreed different dates.
              </Text>
              <DateField control={control} name="startDate" label="New start date" />
              <DateField control={control} name="endDate" label="New end date" />
            </>
          ) : null}
          <AppMessage type="error" text={serverError} testID="server-error" />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => void handleSubmit((v) => onConfirm(v))()}
            loading={submitting}
            disabled={submitting}
            testID="confirm-paid"
          >
            Mark paid
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, Portal } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';

import { adjustmentSchema, type AdjustmentValues } from '../schemas';

type Props = {
  visible: boolean;
  /** "YYYY-MM-01" of the open month the entry goes into. */
  entryMonth: string;
  defaults: AdjustmentValues;
  onDismiss: () => void;
  onConfirm: (values: AdjustmentValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Add or edit an adjustment: a signed amount, a reason, and optionally the month it corrects. */
export function AdjustmentDialog({
  visible,
  entryMonth,
  defaults,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const schema = useMemo(() => adjustmentSchema(entryMonth), [entryMonth]);
  const { control, handleSubmit, reset } = useForm<AdjustmentValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  useEffect(() => {
    if (visible) reset(defaults);
  }, [visible, defaults, reset]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="adjustment-dialog">
        <Dialog.Title>Adjustment</Dialog.Title>
        <Dialog.ScrollArea>
          <FormField
            control={control}
            name="amount"
            label="Amount"
            prefix="₹"
            hint="Start with − to take money off the balance."
            keyboardType="numbers-and-punctuation"
            maxLength={16}
          />
          <FormField control={control} name="reason" label="Reason" maxLength={300} />
          <FormField
            control={control}
            name="correctsMonth"
            label="Corrects month (optional)"
            hint="YYYY-MM, a closed month this fixes."
            maxLength={7}
          />
          <AppMessage type="error" text={serverError} testID="server-error" />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => void handleSubmit((v) => onConfirm(v))()}
            loading={submitting}
            disabled={submitting}
            testID="confirm-adjustment"
          >
            Save
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

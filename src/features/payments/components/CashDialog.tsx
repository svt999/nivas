import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, Portal, Text } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { FieldMessage } from '@/components/FieldMessage';
import { DialogButton } from '@/components/DialogButton';
import { DateField } from '@/components/DateField';
import { FormField } from '@/components/FormField';

import { ChoiceList } from '@/features/platform/components/ChoiceList';
import { useStyles } from '@/theme/useAppTheme';

import type { PayerParty } from '../api';
import { cashSchema, type CashValues } from '../schemas';

type Props = {
  visible: boolean;
  flatNumber: string;
  /** Amount due as a rupee string, pre-filled. */
  dueRupees: string;
  today: string;
  /** Split bill: the parts still due. The admin says who paid, and the amount follows. */
  parties?: { party: PayerParty; label: string; dueRupees: string }[];
  onDismiss: () => void;
  onConfirm: (values: CashValues, party?: PayerParty) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** Admin records cash received for a bill; it counts as verified straight away. */
export function CashDialog({
  visible,
  flatNumber,
  dueRupees,
  today,
  parties,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const schema = useMemo(() => cashSchema(today), [today]);
  const [party, setParty] = useState<PayerParty | null>(null);
  const [partyError, setPartyError] = useState<string | null>(null);
  const s = useStyles((t) => ({
    label: { ...t.tokens.type.label, color: t.tokens.colors.text },
  }));
  const { control, handleSubmit, reset, setValue } = useForm<CashValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: dueRupees, paidOn: today, note: '' },
  });
  // Clear the choice each time the dialog opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setParty(null);
      setPartyError(null);
    }
  }
  useEffect(() => {
    if (visible) reset({ amount: dueRupees, paidOn: today, note: '' });
  }, [visible, dueRupees, today, reset]);

  const choose = (value: PayerParty) => {
    setParty(value);
    setPartyError(null);
    const chosen = parties?.find((p) => p.party === value);
    if (chosen) setValue('amount', chosen.dueRupees);
  };
  const submit = handleSubmit((v) => {
    if (!parties) return onConfirm(v);
    if (!party) return setPartyError('Choose whether the owner or the tenant paid.');
    return onConfirm(v, party);
  });

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="cash-dialog">
        <Dialog.Title>Record cash · {flatNumber}</Dialog.Title>
        <Dialog.ScrollArea>
          {parties ? (
            <>
              <Text style={s.label}>Who paid?</Text>
              <ChoiceList
                value={party ?? ''}
                onChange={(v) => choose(v as PayerParty)}
                choices={parties.map((p) => ({ value: p.party, label: p.label }))}
                testID="cash-party"
              />
              <FieldMessage error={partyError} testID="error-party" />
            </>
          ) : null}
          <FormField
            control={control}
            name="amount"
            label="Amount received"
            prefix="₹"
            keyboardType="decimal-pad"
            maxLength={15}
          />
          <DateField control={control} name="paidOn" label="Date received" maxDate={today} />
          <FormField control={control} name="note" label="Note (optional)" maxLength={500} />
          <AppMessage type="error" text={serverError} />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => void submit()}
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

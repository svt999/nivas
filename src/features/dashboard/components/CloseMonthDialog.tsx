import { Dialog, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { FormError } from '@/components/FormError';
import { monthLabel } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { ClosePreview } from '../api';

type Props = {
  visible: boolean;
  month: string;
  preview: ClosePreview | null | undefined;
  onDismiss: () => void;
  onConfirm: () => void;
  submitting?: boolean;
  serverError?: string | null;
};

export function closeWarnings(p: ClosePreview): string[] {
  const out: string[] = [];
  if (p.waiting_payments > 0) {
    out.push(`${p.waiting_payments} payment(s) are still waiting for verification.`);
  }
  if (p.out_of_date_bills > 0) out.push(`${p.out_of_date_bills} bill(s) are out of date.`);
  if (p.flats_without_reading > 0) {
    out.push(`${p.flats_without_reading} flat(s) have no reading this month.`);
  }
  return out;
}

/** Confirm closing: the figures being saved, warnings in words, or why it can't close yet. */
export function CloseMonthDialog({
  visible,
  month,
  preview,
  onDismiss,
  onConfirm,
  submitting,
  serverError,
}: Props) {
  const s = useStyles((t) => ({
    body: { ...t.tokens.type.body, color: t.tokens.colors.text, marginBottom: t.tokens.spacing.sm },
    warn: { ...t.tokens.type.body, color: t.tokens.colors.warn, marginBottom: t.tokens.spacing.xs },
  }));
  const blocker = preview?.blocker ? userMessage({ message: preview.blocker }) : null;
  const sum = preview?.summary;

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="close-month-dialog">
        <Dialog.Title>Close {monthLabel(month)}</Dialog.Title>
        <Dialog.Content>
          {!preview ? (
            <Text style={s.body}>Checking the month…</Text>
          ) : (
            <>
              {sum ? (
                <Text style={s.body} testID="close-figures">
                  Collected {formatPaise(sum.collected_paise)} · Spent{' '}
                  {formatPaise(sum.spent_paise)} · Closing{' '}
                  {sum.balance_started ? formatPaise(sum.closing_paise) : 'Not set'}
                </Text>
              ) : null}
              {closeWarnings(preview).map((w) => (
                <Text key={w} style={s.warn}>
                  {w}
                </Text>
              ))}
              {blocker ? (
                <FormError message={blocker} testID="close-blocker" />
              ) : (
                <Text style={s.body}>
                  After closing, nothing dated in this month can be changed. Corrections go in as
                  adjustments in an open month.
                </Text>
              )}
            </>
          )}
          <FormError message={serverError} />
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={onConfirm}
            loading={submitting}
            disabled={submitting || !preview?.can_close}
            testID="confirm-close"
          >
            Close month
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

import { Dialog, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

type Props = {
  visible: boolean;
  tenantName: string;
  unpaidPaise: number;
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

/** Asks before ending a tenancy: who loses access, and what is still unpaid. */
export function EndTenancyDialog({
  visible,
  tenantName,
  unpaidPaise,
  busy,
  onConfirm,
  onDismiss,
}: Props) {
  const s = useStyles((t) => ({
    text: { ...t.tokens.type.body, color: t.tokens.colors.text, marginBottom: t.tokens.spacing.sm },
  }));
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="end-tenancy-dialog">
        <Dialog.Title>End the tenancy?</Dialog.Title>
        <Dialog.Content>
          <Text style={s.text}>
            {tenantName} loses access to this flat straight away. Past bills and payments keep their
            name.
          </Text>
          {unpaidPaise > 0 ? (
            <Text style={s.text} testID="end-tenancy-unpaid">
              {formatPaise(unpaidPaise)} is still unpaid. It stays in {tenantName}&apos;s name until
              an admin changes who pays or records a payment.
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton onPress={onConfirm} disabled={busy} testID="end-tenancy-confirm">
            End tenancy
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

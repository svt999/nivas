import { useState } from 'react';
import { Dialog, Portal, Text } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { DialogButton } from '@/components/DialogButton';
import { PayerChoice } from '@/features/tenants/PayerChoice';
import type { PayerSetting } from '@/features/tenants/schemas';
import { useStyles } from '@/theme/useAppTheme';

import type { OverviewRow } from '../api';

type Props = {
  row: OverviewRow | null;
  busy?: boolean;
  serverError?: string | null;
  onConfirm: (payer: PayerSetting) => void;
  onDismiss: () => void;
};

/** Admin changes who pays one bill that has no waiting or verified payment. */
export function ChangePayerDialog({ row, busy, serverError, onConfirm, onDismiss }: Props) {
  const [payer, setPayer] = useState<PayerSetting>(row?.payer ?? 'tenant');
  // Start from the bill's current payer each time a different bill is opened.
  const [shownRow, setShownRow] = useState(row);
  if (row !== shownRow) {
    setShownRow(row);
    if (row) setPayer(row.payer);
  }
  const s = useStyles((t) => ({ text: { ...t.tokens.type.body, color: t.tokens.colors.text } }));
  return (
    <Portal>
      <Dialog visible={!!row} onDismiss={onDismiss} testID="payer-dialog">
        <Dialog.Title>{`Who pays this bill? · ${row?.flat_number ?? ''}`}</Dialog.Title>
        <Dialog.Content>
          <Text style={s.text}>
            {row && !row.tenancy_active
              ? 'The tenancy has ended, so only the owner can take over this bill.'
              : 'This changes this bill only.'}
          </Text>
          <PayerChoice
            value={payer}
            onChange={setPayer}
            only={row && !row.tenancy_active ? ['owner'] : undefined}
            testID="bill-payer"
          />
          <AppMessage type="error" text={serverError} />
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton
            onPress={() => onConfirm(payer)}
            loading={busy}
            disabled={busy || payer === row?.payer}
            testID="confirm-payer"
          >
            Change payer
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

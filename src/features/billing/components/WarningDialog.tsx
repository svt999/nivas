import { Dialog, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { groupIndian } from '@/lib/format';

type Props = {
  visible: boolean;
  warning: 'high' | 'low';
  litres: number;
  onConfirm: () => void;
  onChange: () => void;
};

/** High or near-zero usage: the admin can still save after confirming. */
export function WarningDialog({ visible, warning, litres, onConfirm, onChange }: Props) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onChange} testID="warning-dialog">
        <Dialog.Title>Please check this reading</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyLarge">
            {warning === 'high'
              ? `Usage is more than double the usual: ${groupIndian(String(litres))} litres.`
              : `Usage is close to zero: ${groupIndian(String(litres))} litres.`}{' '}
            Save it anyway?
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onChange} testID="warning-change">
            Change
          </DialogButton>
          <DialogButton onPress={onConfirm} testID="warning-confirm">
            Confirm
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

import { useState } from 'react';
import { View } from 'react-native';
import { Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { BigButton } from '@/components/BigButton';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

type Props = {
  /** Whether the viewer may hand over the role (block admin or apartment admin). */
  canManage: boolean;
  /** The flat's owner has joined the app. */
  joined: boolean;
  /** The flat's owner already is the block admin. */
  isBlockAdmin: boolean;
  ownerName: string;
  blockName: string;
  /** Name of the current block admin if known (their flat's owner name), else null. */
  currentAdminName: string | null;
  onConfirm: () => Promise<unknown>;
  busy?: boolean;
};

/** "Make block admin" for a joined owner, with a confirmation naming both people (US6, FR-030). */
export function BlockAdminAction({
  canManage,
  joined,
  isBlockAdmin,
  ownerName,
  blockName,
  currentAdminName,
  onConfirm,
  busy,
}: Props) {
  const [open, setOpen] = useState(false);
  const styles = useStyles((t) => ({
    text: { ...t.tokens.type.body },
    gap: { marginTop: t.tokens.spacing.md },
  }));
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (!canManage || !joined || isBlockAdmin) return null;

  const confirm = async () => {
    setOpen(false);
    setMessage(null);
    try {
      await onConfirm();
      setMessage({
        text: `${ownerName} is now the block admin of block ${blockName}.`,
        error: false,
      });
    } catch (e) {
      setMessage({ text: userMessage(e), error: true });
    }
  };

  return (
    <View>
      <BigButton
        mode="outlined"
        icon="account-tie"
        onPress={() => setOpen(true)}
        loading={busy}
        disabled={busy}
        testID="make-block-admin"
      >
        Make block admin
      </BigButton>
      {message ? (
        <HelperText
          type={message.error ? 'error' : 'info'}
          visible
          style={styles.text}
          testID="block-admin-message"
        >
          {message.text}
        </HelperText>
      ) : null}
      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)}>
          <Dialog.Title>Make {ownerName} the block admin?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyLarge" testID="block-admin-confirm-text">
              {currentAdminName
                ? `${currentAdminName} will stop being the block admin of block ${blockName} and keeps only owner access. ${ownerName} becomes the block admin.`
                : `${ownerName} becomes the block admin of block ${blockName}.`}
            </Text>
            <Text variant="bodyLarge" style={styles.gap}>
              A block can have only one block admin.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setOpen(false)}>Cancel</DialogButton>
            <DialogButton onPress={() => void confirm()} testID="confirm-block-admin">
              Make block admin
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

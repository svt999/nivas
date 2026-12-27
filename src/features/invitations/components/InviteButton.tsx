import { useState } from 'react';
import { View } from 'react-native';
import { Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { BigButton } from '@/components/BigButton';
import { StatusChip } from '@/components/StatusChip';
import type { InvitationStatus } from '@/features/flats/api';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import { useSendInvite } from '../api';
import { INVITATION_CHIP } from '../rules';

/** Invitation status label for lists and the flat screen. */
export function InvitationChip({ status }: { status: InvitationStatus | undefined }) {
  if (!status) return null;
  const { label, tone } = INVITATION_CHIP[status];
  return <StatusChip label={label} tone={tone} testID={`invitation-${status}`} />;
}

type Props = {
  flatId: string;
  email: string | null;
  status: InvitationStatus | undefined;
};

/** Invite / Resend for one flat (FR-012–FR-014). Hidden once the owner has joined. */
export function InviteButton({ flatId, email, status }: Props) {
  const send = useSendInvite();
  const styles = useStyles((t) => ({ text: { ...t.tokens.type.body } }));
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (status === 'joined') return null;

  const hasEmail = !!email;
  const label =
    status === 'invited' || status === 'invite_expired' ? 'Resend invite' : 'Invite owner';

  const onPress = async () => {
    setMessage(null);
    try {
      await send.mutateAsync(flatId);
      setMessage({ text: `Invitation sent to ${email}. It lasts 7 days.`, error: false });
    } catch (e) {
      setMessage({ text: userMessage(e), error: true });
    }
  };

  return (
    <View>
      <BigButton
        mode="outlined"
        icon="email-fast-outline"
        onPress={() => void onPress()}
        disabled={!hasEmail || send.isPending}
        loading={send.isPending}
        testID="invite-button"
      >
        {label}
      </BigButton>
      {!hasEmail ? (
        <HelperText type="info" visible style={styles.text} testID="invite-hint">
          Add the owner&apos;s email address to send an invitation.
        </HelperText>
      ) : null}
      {message ? (
        <HelperText
          type={message.error ? 'error' : 'info'}
          visible
          style={styles.text}
          testID="invite-message"
        >
          {message.text}
        </HelperText>
      ) : null}
    </View>
  );
}

type DialogProps = {
  visible: boolean;
  ownerName: string;
  /** The current owner is the block admin and will also lose that role (US6). */
  ownerIsBlockAdmin?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

/** Shown before saving a new email or mobile on a joined flat (FR-016, research R11). */
export function ReplacementWarningDialog({
  visible,
  ownerName,
  ownerIsBlockAdmin,
  onConfirm,
  onDismiss,
}: DialogProps) {
  const styles = useStyles((t) => ({ gap: { marginTop: t.tokens.spacing.md } }));
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="replacement-dialog">
        <Dialog.Title>Change the owner?</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyLarge">
            {ownerName} has joined the app. Changing the email or mobile number treats this as a new
            owner: {ownerName} loses access to this flat straight away, and you will need to invite
            the new owner.
          </Text>
          {ownerIsBlockAdmin ? (
            <Text variant="bodyLarge" style={styles.gap} testID="replacement-admin-warning">
              {ownerName} is the block admin and will lose the admin role too. The new owner of this
              flat becomes block admin when they join, unless you choose someone else first.
            </Text>
          ) : null}
          <Text variant="bodyLarge" style={styles.gap}>
            To fix only the name, cancel and leave the email and mobile as they are.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Cancel</DialogButton>
          <DialogButton onPress={onConfirm} testID="replacement-confirm">
            Change owner
          </DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

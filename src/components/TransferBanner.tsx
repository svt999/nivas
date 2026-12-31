import { useState } from 'react';
import { View } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { formatTimeLeft } from '@/features/transfer/timeLeft';
import { useStyles } from '@/theme/useAppTheme';

import { AppMessage } from './AppMessage';
import { DialogButton } from './DialogButton';
import { NoticeBar } from './NoticeBar';
import { OutlinedButton } from './OutlinedButton';
import { PrimaryButton } from './PrimaryButton';

type Action = 'accept' | 'decline' | 'cancel';

type Props = {
  /** 'to': the user was asked (Accept / Decline). 'from': the user sent it (Cancel). */
  direction: 'from' | 'to';
  otherName: string;
  scopeName: string;
  expiresAt: string;
  now?: Date;
  busy?: boolean;
  error?: string | null;
  onAction: (action: Action) => void;
};

const CONFIRM: Record<Action, { title: string; body: string; button: string }> = {
  accept: {
    title: 'Become the admin?',
    body: 'You will become the admin and keep your owner role. The current admin keeps only their owner role.',
    button: 'Accept',
  },
  decline: {
    title: 'Decline the admin role?',
    body: 'The current admin stays the same. They can send a new request later.',
    button: 'Decline',
  },
  cancel: {
    title: 'Cancel this request?',
    body: 'You stay the admin. You can send a new request later.',
    button: 'Cancel request',
  },
};

/** Pending admin transfer: shown on every screen until acted on (feature 013 US3). */
export function TransferBanner({
  direction,
  otherName,
  scopeName,
  expiresAt,
  now,
  busy,
  error,
  onAction,
}: Props) {
  const [confirm, setConfirm] = useState<Action | null>(null);
  const s = useStyles((t) => ({
    buttons: { flexDirection: 'row' as const, gap: t.tokens.spacing.md },
    button: { flex: 1 },
    dialogBody: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));

  const title =
    direction === 'to'
      ? `${otherName} wants to make you admin of ${scopeName}`
      : `Waiting for ${otherName} to accept admin of ${scopeName}`;
  const timeLeft = formatTimeLeft(expiresAt, now);

  return (
    <NoticeBar>
      <AppMessage
        type="info"
        closable={false}
        title={title}
        text={timeLeft}
        textTestID="transfer-time-left"
        testID={`transfer-banner-${direction}`}
      >
        <AppMessage type="error" text={error} testID="transfer-error" />
        {direction === 'to' ? (
          <View style={s.buttons}>
            <View style={s.button}>
              <PrimaryButton
                onPress={() => setConfirm('accept')}
                disabled={busy}
                testID="transfer-accept"
              >
                Accept
              </PrimaryButton>
            </View>
            <View style={s.button}>
              <OutlinedButton
                onPress={() => setConfirm('decline')}
                disabled={busy}
                testID="transfer-decline"
              >
                Decline
              </OutlinedButton>
            </View>
          </View>
        ) : (
          <OutlinedButton
            onPress={() => setConfirm('cancel')}
            disabled={busy}
            testID="transfer-cancel"
          >
            Cancel request
          </OutlinedButton>
        )}
      </AppMessage>

      <Portal>
        <Dialog visible={confirm !== null} onDismiss={() => setConfirm(null)}>
          {confirm ? (
            <>
              <Dialog.Title>{CONFIRM[confirm].title}</Dialog.Title>
              <Dialog.Content>
                <Text style={s.dialogBody}>{CONFIRM[confirm].body}</Text>
              </Dialog.Content>
              <Dialog.Actions>
                <DialogButton onPress={() => setConfirm(null)}>Back</DialogButton>
                <DialogButton
                  testID="transfer-confirm"
                  onPress={() => {
                    const action = confirm;
                    setConfirm(null);
                    onAction(action);
                  }}
                >
                  {CONFIRM[confirm].button}
                </DialogButton>
              </Dialog.Actions>
            </>
          ) : null}
        </Dialog>
      </Portal>
    </NoticeBar>
  );
}

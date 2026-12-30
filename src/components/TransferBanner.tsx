import { useState } from 'react';
import { View } from 'react-native';
import { Dialog, Icon, Portal, Text } from 'react-native-paper';

import { formatTimeLeft } from '@/features/transfer/timeLeft';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

import { DialogButton } from './DialogButton';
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
  const { tokens } = useAppTheme();
  const [confirm, setConfirm] = useState<Action | null>(null);
  const s = useStyles((t) => ({
    banner: {
      gap: t.tokens.spacing.sm,
      paddingHorizontal: t.tokens.spacing.lg,
      paddingVertical: t.tokens.spacing.md,
      backgroundColor: t.tokens.colors.iconBackground,
      borderBottomWidth: 1,
      borderBottomColor: t.tokens.colors.line,
    },
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.tokens.spacing.md },
    body: { flex: 1 },
    title: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text, fontWeight: '700' as const },
    meta: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
    error: { ...t.tokens.type.secondary, color: t.tokens.colors.bad },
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
    <View style={s.banner} accessibilityRole="alert" testID={`transfer-banner-${direction}`}>
      <View style={s.row}>
        <Icon source="account-switch" size={tokens.size.icon} color={tokens.colors.primary} />
        <View style={s.body}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.meta} testID="transfer-time-left">
            {timeLeft}
          </Text>
          {error ? (
            <Text style={s.error} testID="transfer-error">
              {error}
            </Text>
          ) : null}
        </View>
      </View>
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
    </View>
  );
}

import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusChip, type ChipTone } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { ChoiceList } from '@/features/platform/components/ChoiceList';
import { formatDisplayDate } from '@/lib/dates';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import {
  useCandidates,
  useMyTransfers,
  useRequestTransfer,
  useTransferHistory,
  type HistoryRow,
  type TransferScope,
} from './api';
import { formatTimeLeft } from './timeLeft';

const STATUS: Record<HistoryRow['status'], { tone: ChipTone; label: string }> = {
  pending: { tone: 'warn', label: 'Waiting' },
  accepted: { tone: 'ok', label: 'Accepted' },
  declined: { tone: 'bad', label: 'Declined' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  expired: { tone: 'neutral', label: 'Expired' },
  superseded: { tone: 'neutral', label: 'Ended' },
};

/** Admin: offer the admin role to another member; see pending, resend and history (US2, US5). */
export function TransferScreen({ scope, scopeId }: { scope: TransferScope; scopeId: string }) {
  useTopBar({ title: 'Transfer admin role' });
  const { userId } = useAuth();
  const mine = useMyTransfers(userId);
  const history = useTransferHistory(scope, scopeId);
  const request = useRequestTransfer();
  const [choice, setChoice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));

  const inScope = (mine.data ?? []).filter(
    (t) =>
      t.scope === scope &&
      (scope === 'block' ? t.block_id === scopeId : t.apartment_id === scopeId),
  );
  const pending = inScope.find((t) => t.direction === 'from');
  const resendable = inScope.find((t) => t.direction === 'resend');
  const candidates = useCandidates(scope, scopeId, !pending);
  const list = candidates.data ?? [];
  const chosen = list.find((c) => c.user_id === choice);

  const send = async () => {
    setConfirming(false);
    setError(null);
    try {
      await request.mutateAsync({
        scope,
        scopeId,
        toUserId: choice,
        resentFrom: resendable?.id ?? null,
      });
      setSent(true);
      setChoice('');
    } catch (e) {
      setError(userMessage(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content}>
      {pending ? (
        <DetailCard title="Waiting for an answer" testID="transfer-pending">
          <Text style={s.body}>
            You asked {pending.other_name} to become admin of {pending.scope_name}.
          </Text>
          <Text style={s.body}>{formatTimeLeft(pending.expires_at)}</Text>
          <Text style={s.body}>You can cancel it from the banner at the top.</Text>
        </DetailCard>
      ) : (
        <DetailCard title={resendable ? 'Send a new request' : 'Choose the new admin'}>
          {resendable ? (
            <Text style={s.body} testID="transfer-resend-note">
              Your request to {resendable.other_name} was{' '}
              {resendable.status === 'declined' ? 'declined' : 'not answered in time'}. You are
              still the admin. Send a new 7-day request to them or someone else.
            </Text>
          ) : (
            <Text style={s.body}>
              They must accept within 7 days. You keep your owner role; they become admin and keep
              theirs.
            </Text>
          )}
          {candidates.error ? (
            <AppMessage
              type="error"
              text={userMessage(candidates.error)}
              testID="transfer-load-error"
            />
          ) : candidates.isPending ? (
            <Text style={s.body}>Loading…</Text>
          ) : list.length === 0 ? (
            <Text style={s.body} testID="transfer-no-candidates">
              There is nobody to hand over to yet. The new admin must own a flat in this {scope} and
              have signed in at least once. Add a flat, send the owner an invitation, and ask them
              to sign in. Then come back here.
            </Text>
          ) : (
            <ChoiceList
              value={choice}
              onChange={setChoice}
              choices={list.map((c) => ({
                value: c.user_id,
                label: [c.name, c.flats].filter(Boolean).join(' · '),
              }))}
              testID="transfer-candidate"
            />
          )}
          <AppMessage
            type="error"
            text={error}
            onClose={() => setError(null)}
            testID="transfer-send-error"
          />
          <AppMessage type="success" text={sent ? 'Request sent.' : null} testID="transfer-sent" />
          <PrimaryButton
            onPress={() =>
              choice ? setConfirming(true) : setError('Choose who should take over.')
            }
            loading={request.isPending}
            disabled={request.isPending || list.length === 0}
            testID="transfer-send"
          >
            {resendable ? 'Resend request' : 'Send request'}
          </PrimaryButton>
        </DetailCard>
      )}

      <DetailCard title="History">
        {(history.data ?? []).length === 0 ? (
          <Text style={s.body}>No transfer requests yet.</Text>
        ) : (
          (history.data ?? []).map((h) => (
            <IconRow
              key={h.id}
              icon="account-switch"
              label={`${h.from_name} → ${h.to_name}`}
              meta={`Sent ${formatDisplayDate(h.created_at.slice(0, 10))}${
                h.ended_at ? ` · Ended ${formatDisplayDate(h.ended_at.slice(0, 10))}` : ''
              }`}
              chip={<StatusChip tone={STATUS[h.status].tone} label={STATUS[h.status].label} />}
              testID={`transfer-history-${h.id}`}
            />
          ))
        )}
      </DetailCard>

      <Portal>
        <Dialog visible={confirming} onDismiss={() => setConfirming(false)}>
          <Dialog.Title>Send the request?</Dialog.Title>
          <Dialog.Content>
            <Text style={s.body}>
              {chosen?.name ?? 'They'} will be asked to become the admin. Nothing changes until they
              accept.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setConfirming(false)}>Back</DialogButton>
            <DialogButton onPress={() => void send()} testID="transfer-send-confirm">
              Send
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

/** Link shown to admins on their home screen. */
export function TransferLink({ onPress }: { onPress: () => void }) {
  return (
    <OutlinedButton icon="account-switch" onPress={onPress} testID="open-transfer">
      Transfer admin role
    </OutlinedButton>
  );
}

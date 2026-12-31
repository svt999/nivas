import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import {
  useAmcContracts,
  useDeleteAmc,
  useMarkAmcPaid,
  useMarkAmcUnpaid,
  useUpdateAmc,
  type AmcRow,
} from '@/features/amc/api';
import { AmcCard } from '@/features/amc/components/AmcCard';
import { AmcForm } from '@/features/amc/components/AmcForm';
import { MarkPaidDialog } from '@/features/amc/components/MarkPaidDialog';
import { shortDate, todayString } from '@/features/amc/term';
import { useSpendingHistory } from '@/features/expenses/api';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { paiseToRupeeInput } from '@/lib/format';
import { displayPerson } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

/** One contract: owners view it; admins edit, mark paid or unpaid, and delete it. */
export default function AmcScreen() {
  const { blockId, amcId } = useLocalSearchParams<{ blockId: string; amcId: string }>();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const contracts = useAmcContracts(access ? blockId : undefined);
  const row = contracts.data?.find((r) => r.id === amcId);
  useTopBar({ title: row ? `${row.amc_type === 'lift' ? 'Lift' : 'Generator'} AMC` : 'Contract' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (scope.loading || (access && contracts.isPending)) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this contract."
      />
    );
  }
  if (contracts.error) {
    return (
      <CenteredMessage
        error
        title="Couldn't load the contract"
        body={userMessage(contracts.error)}
      />
    );
  }
  if (!row) return <CenteredMessage error title="Not found" body="This item no longer exists." />;

  if (!access.isAdmin) {
    return (
      <ScrollView contentContainerStyle={s.content}>
        <DetailCard>
          <AmcCard row={row} />
          {row.note ? <IconRow icon="note-text-outline" label={row.note} /> : null}
        </DetailCard>
      </ScrollView>
    );
  }
  return <EditAmc blockId={blockId} row={row} />;
}

function EditAmc({ blockId, row }: { blockId: string; row: AmcRow }) {
  const router = useRouter();
  const update = useUpdateAmc(blockId, row.id);
  const markPaid = useMarkAmcPaid(blockId, row.id);
  const markUnpaid = useMarkAmcUnpaid(blockId, row.id);
  const remove = useDeleteAmc(blockId, row.id);
  const history = useSpendingHistory(blockId);
  const [serverError, setServerError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [confirm, setConfirm] = useState<'unpaid' | 'delete' | null>(null);
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));
  const changes = (history.data ?? []).filter((h) => h.row_id === row.id);

  const run = async (action: () => Promise<unknown>, leave = false) => {
    setServerError(null);
    try {
      await action();
      if (leave) router.back();
    } catch (e) {
      setServerError(userMessage(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <AmcCard row={row} />
        {row.paid_on ? (
          <OutlinedButton onPress={() => setConfirm('unpaid')} testID="mark-unpaid">
            Mark unpaid
          </OutlinedButton>
        ) : (
          <PrimaryButton icon="check" onPress={() => setPaying(true)} testID="mark-paid">
            Mark paid
          </PrimaryButton>
        )}
        <AppMessage type="error" text={serverError} testID="server-error" />
      </DetailCard>

      <DetailCard title="Edit contract">
        <AmcForm
          // Remount after a save elsewhere (e.g. mark paid moved the term) so the form shows it.
          key={`${row.start_date}-${row.end_date}-${row.paid_on ?? ''}`}
          defaults={{
            amcType: row.amc_type,
            vendor: row.vendor,
            startDate: row.start_date,
            endDate: row.end_date,
            amount: paiseToRupeeInput(row.amount_paise),
            note: row.note ?? '',
          }}
          submitting={update.isPending}
          submitLabel="Save changes"
          onSubmit={(values) => run(() => update.mutateAsync(values), true)}
        />
      </DetailCard>

      <OutlinedButton icon="delete" onPress={() => setConfirm('delete')} testID="delete-amc">
        Delete contract
      </OutlinedButton>

      {changes.length > 0 ? (
        <DetailCard title="Changes">
          {changes.map((h) => (
            <IconRow
              key={h.id}
              icon="history"
              label={`${h.action === 'insert' ? 'Added' : h.action === 'update' ? 'Changed' : 'Deleted'} by ${displayPerson(h.actor_email, 'unknown')}`}
              meta={new Date(h.created_at).toLocaleString()}
            />
          ))}
        </DetailCard>
      ) : null}

      <MarkPaidDialog
        visible={paying}
        contract={row}
        today={todayString()}
        onDismiss={() => {
          setPaying(false);
          setPayError(null);
        }}
        submitting={markPaid.isPending}
        serverError={payError}
        onConfirm={async (values) => {
          setPayError(null);
          try {
            await markPaid.mutateAsync(values);
            setPaying(false);
          } catch (e) {
            setPayError(userMessage(e));
          }
        }}
      />

      <Portal>
        <Dialog
          visible={confirm !== null}
          onDismiss={() => setConfirm(null)}
          testID="confirm-dialog"
        >
          <Dialog.Title>
            {confirm === 'delete' ? 'Delete this contract?' : 'Mark as unpaid?'}
          </Dialog.Title>
          <Dialog.Content>
            <Text style={s.body}>
              {confirm === 'delete'
                ? 'The contract is removed. If it was paid, it no longer counts as spending. The change is kept in the history.'
                : `The payment on ${row.paid_on ? shortDate(row.paid_on) : ''} will no longer count as spending.`}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setConfirm(null)}>Cancel</DialogButton>
            <DialogButton
              testID="confirm-action"
              onPress={() => {
                const action = confirm;
                setConfirm(null);
                void (action === 'delete'
                  ? run(() => remove.mutateAsync(), true)
                  : run(() => markUnpaid.mutateAsync()));
              }}
            >
              {confirm === 'delete' ? 'Delete' : 'Mark unpaid'}
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

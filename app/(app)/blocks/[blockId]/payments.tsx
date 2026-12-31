import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { AppMessage } from '@/components/AppMessage';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { shortDate, todayString } from '@/features/amc/term';
import {
  useChangeBillPayer,
  usePaymentOverview,
  useRecordCash,
  useRejectPayment,
  useUndoVerification,
  useVerifyPayment,
  useWaitingPayments,
  type OverviewRow,
} from '@/features/payments/api';
import { CashDialog } from '@/features/payments/components/CashDialog';
import { ChangePayerDialog } from '@/features/payments/components/ChangePayerDialog';
import { ReasonDialog } from '@/features/payments/components/ReasonDialog';
import { WaitingPaymentItem } from '@/features/payments/components/WaitingPaymentItem';
import { canChangePayer, cashParties, partyText } from '@/features/payments/payer';
import { billStatusLabel, billStatusTone } from '@/features/payments/status';
import { canDo } from '@/features/scope/api';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { useEnteredBy } from '@/features/secretary/useEnteredBy';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise, paiseToRupeeInput } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

type ReasonTarget = { kind: 'reject' | 'undo'; paymentId: string } | null;

/** Admin: waiting UPI reports to verify or reject, and the month's bills with cash and undo. */
export default function PaymentsScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const access = useBlockAccess(blockId);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const waiting = useWaitingPayments(canDo(access, 'payments') ? blockId : undefined);
  const overview = usePaymentOverview(canDo(access, 'payments') ? blockId : undefined, month);
  const nameOf = useEnteredBy(
    canDo(access, 'payments') ? blockId : undefined,
    (overview.data ?? []).flatMap((r) => r.payments.map((p) => p.reviewed_by)),
  );
  const verify = useVerifyPayment(blockId);
  const reject = useRejectPayment(blockId);
  const undo = useUndoVerification(blockId);
  const cash = useRecordCash(blockId);
  const changePayer = useChangeBillPayer(blockId);
  const [reasonFor, setReasonFor] = useState<ReasonTarget>(null);
  const [cashFor, setCashFor] = useState<OverviewRow | null>(null);
  const [payerFor, setPayerFor] = useState<OverviewRow | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  useTopBar({ title: 'Payments', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    heading: { ...t.tokens.type.title, color: t.tokens.colors.text, fontWeight: '600' },
    empty: { ...t.tokens.type.body, color: t.tokens.colors.text },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
  }));

  if (!canDo(access, 'payments')) {
    return (
      <CenteredMessage error title="No access" body="Only block admins can verify payments." />
    );
  }

  const closeDialogs = () => {
    setReasonFor(null);
    setCashFor(null);
    setPayerFor(null);
    setDialogError(null);
  };

  const today = todayString();
  const cashSplit = cashFor?.payer === 'split' ? cashParties(cashFor) : undefined;
  const verifiedOf = (row: OverviewRow) => row.payments.filter((p) => p.status === 'verified');

  return (
    <ScrollView contentContainerStyle={s.content}>
      <Text style={s.heading}>Waiting for verification</Text>
      <AppMessage type="error" text={listError} testID="list-error" />
      {waiting.isPending ? (
        <Text style={s.empty}>Loading…</Text>
      ) : waiting.data && waiting.data.length > 0 ? (
        waiting.data.map((item) => (
          <WaitingPaymentItem
            key={item.payment_id}
            item={item}
            verifying={verify.isPending && verify.variables === item.payment_id}
            onVerify={() => {
              setListError(null);
              verify.mutate(item.payment_id, { onError: (e) => setListError(userMessage(e)) });
            }}
            onReject={() => setReasonFor({ kind: 'reject', paymentId: item.payment_id })}
          />
        ))
      ) : (
        <Text style={s.empty} testID="no-waiting">
          Nothing to check right now.
        </Text>
      )}

      <MonthPicker
        month={month}
        onPrevious={() => setMonth((m) => shiftMonth(m, -1))}
        onNext={() => setMonth((m) => shiftMonth(m, 1))}
      />
      <DetailCard title={`${monthLabel(month)} bills`}>
        {overview.data && overview.data.length > 0 ? (
          overview.data.map((row) => (
            <View key={row.bill_id} testID={`overview-${row.flat_number}`}>
              <IconRow
                icon="home"
                label={row.flat_number}
                meta={[
                  row.parties.length === 1
                    ? `Payer: ${partyText(row.parties[0]!.party, row.parties[0]!.name)}`
                    : 'Split bill',
                  `Paid ${formatPaise(row.verified_paise)} of ${formatPaise(row.total_paise)}`,
                  ...verifiedOf(row)
                    .map((p) => nameOf(p.reviewed_by))
                    .filter(Boolean)
                    .map((n) => `Entered by ${n}`),
                ].join(' · ')}
                chip={
                  <StatusChip
                    label={billStatusLabel(row.status, row.due_paise, row.paid_by_cash)}
                    tone={billStatusTone(row.status)}
                  />
                }
              />
              {row.payer === 'split'
                ? row.parties.map((p) => (
                    <IconRow
                      key={p.party}
                      icon={p.party === 'tenant' ? 'water' : 'home-city'}
                      label={partyText(p.party, p.name)}
                      meta={`${p.party === 'tenant' ? 'Water' : 'Maintenance'} · ${formatPaise(p.amount_paise)}`}
                      chip={
                        <StatusChip
                          label={billStatusLabel(p.status, p.due_paise)}
                          tone={billStatusTone(p.status)}
                        />
                      }
                      testID={`part-${row.flat_number}-${p.party}`}
                    />
                  ))
                : null}
              <View style={s.actions}>
                {cashParties(row).length > 0 ? (
                  <OutlinedButton
                    icon="cash"
                    onPress={() => setCashFor(row)}
                    testID={`cash-${row.flat_number}`}
                  >
                    Record cash
                  </OutlinedButton>
                ) : null}
                {access?.isAdmin && canChangePayer(row) ? (
                  <OutlinedButton
                    icon="account-switch"
                    onPress={() => setPayerFor(row)}
                    testID={`payer-${row.flat_number}`}
                  >
                    Change payer
                  </OutlinedButton>
                ) : null}
                {verifiedOf(row).map((p) => (
                  <OutlinedButton
                    key={p.id}
                    icon="undo"
                    onPress={() => setReasonFor({ kind: 'undo', paymentId: p.id })}
                    testID={`undo-${p.id}`}
                  >
                    {`Undo ${formatPaise(p.amount_paise)} · ${shortDate(p.paid_on)}`}
                  </OutlinedButton>
                ))}
              </View>
            </View>
          ))
        ) : (
          <Text style={s.empty}>
            {overview.isPending ? 'Loading…' : 'No bills for this month.'}
          </Text>
        )}
      </DetailCard>

      <ReasonDialog
        visible={!!reasonFor}
        title={reasonFor?.kind === 'undo' ? 'Undo verification' : 'Reject payment'}
        confirmLabel={reasonFor?.kind === 'undo' ? 'Undo' : 'Reject'}
        submitting={reject.isPending || undo.isPending}
        serverError={dialogError}
        onDismiss={closeDialogs}
        onConfirm={async (values) => {
          if (!reasonFor) return;
          setDialogError(null);
          try {
            const run = reasonFor.kind === 'undo' ? undo : reject;
            await run.mutateAsync({ paymentId: reasonFor.paymentId, values });
            closeDialogs();
          } catch (e) {
            setDialogError(userMessage(e));
          }
        }}
      />
      <ChangePayerDialog
        row={payerFor}
        busy={changePayer.isPending}
        serverError={dialogError}
        onDismiss={closeDialogs}
        onConfirm={(payer) => {
          if (!payerFor) return;
          setDialogError(null);
          changePayer.mutate(
            { billId: payerFor.bill_id, payer },
            { onSuccess: closeDialogs, onError: (e) => setDialogError(userMessage(e)) },
          );
        }}
      />
      <CashDialog
        visible={!!cashFor}
        flatNumber={cashFor?.flat_number ?? ''}
        dueRupees={cashFor ? paiseToRupeeInput(cashFor.due_paise) : ''}
        today={today}
        parties={cashSplit?.map((p) => ({
          party: p.party,
          label: `${partyText(p.party, p.name)} · ${formatPaise(p.due_paise)} due`,
          dueRupees: paiseToRupeeInput(p.due_paise),
        }))}
        submitting={cash.isPending}
        serverError={dialogError}
        onDismiss={closeDialogs}
        onConfirm={async (values, party) => {
          if (!cashFor) return;
          setDialogError(null);
          try {
            await cash.mutateAsync({ billId: cashFor.bill_id, values, party });
            closeDialogs();
          } catch (e) {
            setDialogError(userMessage(e));
          }
        }}
      />
    </ScrollView>
  );
}

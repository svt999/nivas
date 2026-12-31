import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import {
  useAdjustments,
  useClosePreview,
  useCloseMonth,
  useDeleteAdjustment,
  useMonthSummary,
  useSaveAdjustment,
  useSetStartingBalance,
  useStartingBalance,
  useTrackingStartMonth,
  type Adjustment,
} from '@/features/dashboard/api';
import { AdjustmentDialog } from '@/features/dashboard/components/AdjustmentDialog';
import { CloseMonthDialog } from '@/features/dashboard/components/CloseMonthDialog';
import { MonthDashboard } from '@/features/dashboard/components/MonthDashboard';
import { StartingBalanceForm } from '@/features/dashboard/components/StartingBalanceForm';
import type { AdjustmentValues } from '@/features/dashboard/schemas';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise, paiseToRupeeInput } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

type AdjustmentTarget = { adjustment: Adjustment | null } | null;

/** Admin month dashboard: figures, balance, adjustments and month close. */
export default function DashboardScreen() {
  const params = useLocalSearchParams<{ blockId: string; month?: string }>();
  const { blockId } = params;
  const access = useBlockAccess(blockId);
  const [month, setMonth] = useState(() =>
    /^\d{4}-\d{2}-01$/.test(params.month ?? '')
      ? (params.month as string)
      : shiftMonth(monthStart(new Date()), -1),
  );
  const admin = !!access?.isAdmin;
  const summary = useMonthSummary(admin ? blockId : undefined, month);
  const start = useStartingBalance(admin ? blockId : undefined);
  const trackingStartMonth = useTrackingStartMonth(admin ? blockId : undefined);
  const adjustments = useAdjustments(admin ? blockId : undefined, month);
  const setStart = useSetStartingBalance(blockId);
  const close = useCloseMonth(blockId);
  const saveAdj = useSaveAdjustment(blockId, month);
  const deleteAdj = useDeleteAdjustment(blockId);
  const [closing, setClosing] = useState(false);
  const preview = useClosePreview(blockId, month, closing);
  const [adjFor, setAdjFor] = useState<AdjustmentTarget>(null);
  const [error, setError] = useState<string | null>(null);
  useTopBar({ title: 'Dashboard', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
  }));
  const adjDefaults = useMemo<AdjustmentValues>(
    () =>
      adjFor?.adjustment
        ? {
            amount: paiseToRupeeInput(adjFor.adjustment.amount_paise),
            reason: adjFor.adjustment.reason,
            correctsMonth: adjFor.adjustment.corrects_month?.slice(0, 7) ?? '',
          }
        : { amount: '', reason: '', correctsMonth: '' },
    [adjFor],
  );

  if (!admin) {
    return (
      <CenteredMessage error title="No access" body="Only block admins can see the dashboard." />
    );
  }

  const data = summary.data;
  const open = data ? !data.is_closed : false;

  return (
    <ScrollView contentContainerStyle={s.content}>
      <MonthPicker
        month={month}
        onPrevious={() => setMonth((m) => shiftMonth(m, -1))}
        onNext={() => setMonth((m) => shiftMonth(m, 1))}
      />
      {start.isFetched && !start.data ? (
        trackingStartMonth.isError ? (
          <CenteredMessage
            error
            title="Couldn't load the starting month"
            body={userMessage(trackingStartMonth.error)}
          />
        ) : trackingStartMonth.isFetched ? (
          <StartingBalanceForm
            defaults={{
              startMonth: trackingStartMonth.data?.slice(0, 7) ?? month.slice(0, 7),
              amount: '',
            }}
            fixedStartMonth={trackingStartMonth.data?.slice(0, 7) ?? null}
            submitting={setStart.isPending}
            serverError={error}
            onSubmit={async (v) => {
              setError(null);
              try {
                await setStart.mutateAsync(v);
              } catch (e) {
                setError(userMessage(e));
              }
            }}
          />
        ) : null
      ) : null}

      {summary.isPending ? (
        <CenteredMessage loading />
      ) : summary.isError ? (
        <CenteredMessage error title="Couldn't load" body={userMessage(summary.error)} />
      ) : data ? (
        <>
          <MonthDashboard summary={data} />

          <DetailCard title="Adjustments">
            {(adjustments.data ?? []).map((a) => (
              <IconRow
                key={a.id}
                icon="scale-balance"
                label={a.reason}
                meta={a.corrects_month ? `Corrects ${monthLabel(a.corrects_month)}` : undefined}
                amount={formatPaise(a.amount_paise)}
                onPress={open ? () => setAdjFor({ adjustment: a }) : undefined}
                testID={`adjustment-${a.id}`}
              />
            ))}
            {open ? (
              <OutlinedButton
                icon="plus"
                onPress={() => setAdjFor({ adjustment: null })}
                testID="add-adjustment"
              >
                Add adjustment
              </OutlinedButton>
            ) : null}
          </DetailCard>

          {open ? (
            <View style={s.row}>
              <PrimaryButton icon="lock" onPress={() => setClosing(true)} testID="close-month">
                {`Close ${monthLabel(month)}`}
              </PrimaryButton>
            </View>
          ) : null}
        </>
      ) : null}

      <CloseMonthDialog
        visible={closing}
        month={month}
        preview={preview.data}
        submitting={close.isPending}
        serverError={error}
        onDismiss={() => {
          setClosing(false);
          setError(null);
        }}
        onConfirm={() => {
          setError(null);
          close.mutate(month, {
            onSuccess: () => setClosing(false),
            onError: (e) => setError(userMessage(e)),
          });
        }}
      />
      <AdjustmentDialog
        visible={!!adjFor}
        entryMonth={month}
        defaults={adjDefaults}
        submitting={saveAdj.isPending}
        serverError={error}
        onDismiss={() => {
          setAdjFor(null);
          setError(null);
        }}
        onConfirm={async (values) => {
          setError(null);
          try {
            await saveAdj.mutateAsync({ id: adjFor?.adjustment?.id, values });
            setAdjFor(null);
          } catch (e) {
            setError(userMessage(e));
          }
        }}
      />
      {adjFor?.adjustment && open ? (
        <OutlinedButton
          icon="delete"
          onPress={() => {
            const id = adjFor.adjustment?.id;
            if (!id) return;
            deleteAdj.mutate(id, {
              onSuccess: () => setAdjFor(null),
              onError: (e) => setError(userMessage(e)),
            });
          }}
          testID="delete-adjustment"
        >
          Delete this adjustment
        </OutlinedButton>
      ) : null}
    </ScrollView>
  );
}

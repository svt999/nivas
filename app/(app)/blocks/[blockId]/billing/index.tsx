import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { OutlinedButton } from '@/components/OutlinedButton';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useBillingSheet, useGenerateBills, useSaveReading } from '@/features/billing/api';
import { GenerateBar } from '@/features/billing/components/BillList';
import { ReadingRow } from '@/features/billing/components/ReadingRow';
import { previousMonth } from '@/features/billing/reading';
import { canDo } from '@/features/scope/api';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { lastEditor, useEnteredBy, useReadingAuthors } from '@/features/secretary/useEnteredBy';
import { useMonthSummary } from '@/features/tankers/api';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaiseOrDash } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

function Gap() {
  const s = useStyles((t) => ({ gap: { height: t.tokens.spacing.md } }));
  return <View style={s.gap} />;
}

/** Billing month: all active flats with the previous reading filled in, then Generate bills. */
export default function BillingScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  // Feature 014: the readings sheet is for whoever may enter readings or generate bills.
  const isAdmin = canDo(access, 'readings') || canDo(access, 'bills');
  const canEnterReadings = canDo(access, 'readings');
  const canGenerate = canDo(access, 'bills');
  const [month, setMonth] = useState(() => previousMonth(new Date()));
  const [generateError, setGenerateError] = useState<string | null>(null);
  const sheet = useBillingSheet(blockId, month, isAdmin);
  const summary = useMonthSummary(isAdmin ? blockId : undefined, month);
  const save = useSaveReading(blockId, month);
  const authors = useReadingAuthors(blockId, month, isAdmin);
  const authorOf = new Map((authors.data ?? []).map((a) => [a.flat_id, lastEditor(a)]));
  const nameOf = useEnteredBy(blockId, [...authorOf.values()]);
  const generate = useGenerateBills(blockId, month);
  useTopBar({ title: 'Meter readings', month: monthLabel(month) });
  const s = useStyles((t) => ({
    list: { padding: t.tokens.spacing.lg },
    header: { gap: t.tokens.spacing.md, marginBottom: t.tokens.spacing.md },
    footer: { gap: t.tokens.spacing.sm, marginTop: t.tokens.spacing.md },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block."
      />
    );
  }
  if (!isAdmin) {
    return (
      <CenteredMessage title="Your bill" body="Open your bill for the month.">
        <BigButton onPress={() => router.replace(`/blocks/${blockId}/billing/bills`)}>
          View my bill
        </BigButton>
      </CenteredMessage>
    );
  }
  if (sheet.isPending) return <CenteredMessage loading />;
  if (sheet.error) {
    return (
      <CenteredMessage error title="Couldn't load readings" body={userMessage(sheet.error)}>
        <BigButton onPress={() => void sheet.refetch()}>Try again</BigButton>
      </CenteredMessage>
    );
  }

  const rows = sheet.data ?? [];
  const missing = rows.filter((r) => r.current_reading === null).map((r) => r.flat_number);
  const entered = rows.length - missing.length;
  const hasBills = rows.some((r) => r.bill_status !== 'none');

  const onGenerate = async () => {
    setGenerateError(null);
    try {
      await generate.mutateAsync();
      router.push(`/blocks/${blockId}/billing/bills?month=${month}`);
    } catch (e) {
      setGenerateError(userMessage(e));
    }
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.flat_id}
      ItemSeparatorComponent={Gap}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        <View style={s.header}>
          <MonthPicker
            month={month}
            onPrevious={() => setMonth(shiftMonth(month, -1))}
            onNext={() => setMonth(shiftMonth(month, 1))}
          />
          <SummaryCard
            label="Rate this month"
            amount={
              summary.data?.cost_per_kl_paise
                ? `${formatPaiseOrDash(summary.data.cost_per_kl_paise)} / KL`
                : '–'
            }
            caption={`${entered} of ${rows.length} flats entered`}
          />
        </View>
      }
      ListEmptyComponent={
        <CenteredMessage title="No active flats" body="Add flats to this block first." />
      }
      renderItem={({ item }) => (
        <ReadingRow
          row={item}
          onSave={(a) => save.mutateAsync(a)}
          readOnly={!canEnterReadings}
          enteredBy={nameOf(authorOf.get(item.flat_id))}
        />
      )}
      ListFooterComponent={
        rows.length > 0 && canGenerate ? (
          <View style={s.footer}>
            <GenerateBar
              missing={missing}
              hasTankerEntries={(summary.data?.total_tankers ?? 0) > 0}
              busy={generate.isPending}
              regenerate={hasBills}
              onGenerate={() => void onGenerate()}
            />
            {generateError ? (
              <CenteredMessage error title="Couldn't generate bills" body={generateError} />
            ) : null}
            {hasBills ? (
              <OutlinedButton
                onPress={() => router.push(`/blocks/${blockId}/billing/bills?month=${month}`)}
              >
                View bills
              </OutlinedButton>
            ) : null}
          </View>
        ) : undefined
      }
    />
  );
}

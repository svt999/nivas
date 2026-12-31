import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import { useSpendingItems, useSpendingTotals } from '@/features/expenses/api';
import { ExpenseListItem } from '@/features/expenses/components/ExpenseListItem';
import { SpendingSummary } from '@/features/expenses/components/SpendingSummary';
import { canDo } from '@/features/scope/api';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** A block's spending for one month: totals by category and the date-wise list. */
export default function ExpensesMonthScreen() {
  const params = useLocalSearchParams<{ blockId: string; month?: string }>();
  const { blockId } = params;
  const router = useRouter();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const [month, setMonth] = useState(() =>
    /^\d{4}-\d{2}-01$/.test(params.month ?? '') ? (params.month as string) : monthStart(new Date()),
  );
  const items = useSpendingItems(access ? blockId : undefined, month);
  const totals = useSpendingTotals(access ? blockId : undefined, month);
  useTopBar({ title: 'Expenses', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    empty: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text, textAlign: 'center' },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block's expenses."
      />
    );
  }

  const error = items.error ?? totals.error;
  let body;
  if (error) {
    body = (
      <CenteredMessage error title="Couldn't load expenses" body={userMessage(error)}>
        <OutlinedButton
          onPress={() => {
            void items.refetch();
            void totals.refetch();
          }}
        >
          Try again
        </OutlinedButton>
      </CenteredMessage>
    );
  } else if (items.isPending || totals.isPending) {
    body = <CenteredMessage loading />;
  } else {
    const list = items.data ?? [];
    body = (
      <>
        <SpendingSummary totals={totals.data ?? []} />
        {list.length === 0 ? (
          <Text style={s.empty} testID="empty">
            No expenses for {monthLabel(month)} yet.
          </Text>
        ) : (
          <DetailCard title="Expenses">
            {list.map((item) => (
              <ExpenseListItem
                key={`${item.source}-${item.item_id}`}
                item={item}
                onPress={() =>
                  router.push(
                    item.source === 'amc'
                      ? `/blocks/${blockId}/amc/${item.item_id}`
                      : `/blocks/${blockId}/expenses/${item.item_id}?month=${month}`,
                  )
                }
              />
            ))}
          </DetailCard>
        )}
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content}>
      <MonthPicker
        month={month}
        onPrevious={() => setMonth(shiftMonth(month, -1))}
        onNext={() => setMonth(shiftMonth(month, 1))}
      />
      {body}
      {canDo(access, 'expenses') ? (
        <PrimaryButton
          icon="plus"
          onPress={() => router.push(`/blocks/${blockId}/expenses/new?month=${month}`)}
          testID="add-expense"
        >
          Add expense
        </PrimaryButton>
      ) : null}
      <OutlinedButton
        icon="file-document-outline"
        onPress={() => router.push(`/blocks/${blockId}/amc`)}
        testID="open-amc"
      >
        Lift and generator AMC
      </OutlinedButton>
    </ScrollView>
  );
}

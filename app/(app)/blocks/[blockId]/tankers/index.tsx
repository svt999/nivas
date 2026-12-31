import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import { canDo } from '@/features/scope/api';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { lastEditor, useEnteredBy } from '@/features/secretary/useEnteredBy';
import { useDeliveries, useMonthSummary } from '@/features/tankers/api';
import { MonthContent } from '@/features/tankers/components/MonthContent';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Tanker deliveries for one block and month: running summary plus the date-wise list. */
export default function TankerMonthScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const deliveries = useDeliveries(access ? blockId : undefined, month);
  const summary = useMonthSummary(access ? blockId : undefined, month);
  const nameOf = useEnteredBy(
    access ? blockId : undefined,
    (deliveries.data ?? []).map((d) => lastEditor(d)),
  );
  useTopBar({ title: 'Water tankers', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block's tanker deliveries."
      />
    );
  }

  const error = deliveries.error ?? summary.error;
  let body;
  if (error) {
    body = (
      <CenteredMessage error title="Couldn't load deliveries" body={userMessage(error)}>
        <OutlinedButton
          onPress={() => {
            void deliveries.refetch();
            void summary.refetch();
          }}
        >
          Try again
        </OutlinedButton>
      </CenteredMessage>
    );
  } else if (deliveries.isPending || summary.isPending || !summary.data) {
    body = <CenteredMessage loading />;
  } else {
    body = (
      <MonthContent summary={summary.data} deliveries={deliveries.data ?? []} nameOf={nameOf} />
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
      {canDo(access, 'tankers') ? (
        <PrimaryButton
          icon="plus"
          onPress={() => router.push(`/blocks/${blockId}/tankers/new?month=${month}`)}
          accessibilityLabel="Add delivery"
          testID="add-delivery"
        >
          Add delivery
        </PrimaryButton>
      ) : null}
    </ScrollView>
  );
}

import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { useMonthSummary } from '@/features/tankers/api';
import { monthLabel, monthStart } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatKl, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

/** Owner Block tab: this month's tanker summary for the block (read-only). */
export default function BlockScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const access = useBlockAccess(blockId);
  const month = monthStart(new Date());
  const summary = useMonthSummary(access ? blockId : undefined, month);
  useTopBar({ title: 'Block', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!access) {
    return (
      <CenteredMessage title="No access" body="You don't have permission to see this block." />
    );
  }
  if (summary.error) {
    return <CenteredMessage title="Couldn't load the block" body={userMessage(summary.error)} />;
  }
  const data = summary.data;
  return (
    <ScrollView contentContainerStyle={s.content}>
      <SummaryCard
        label="Water tankers this month"
        amount={data ? formatPaise(data.total_cost_paise) : '–'}
        caption={
          data ? `${data.total_tankers} tankers · ${formatKl(data.total_litres)}` : undefined
        }
      />
      {data ? (
        <DetailCard>
          <IconRow
            icon="truck"
            label="Average rate per tanker"
            amount={data.avg_rate_paise === null ? '–' : formatPaise(data.avg_rate_paise)}
          />
          <IconRow
            icon="water"
            label="Cost per KL"
            amount={data.cost_per_kl_paise === null ? '–' : formatPaise(data.cost_per_kl_paise)}
          />
        </DetailCard>
      ) : null}
    </ScrollView>
  );
}

import { View } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { SummaryCard } from '@/components/SummaryCard';
import { formatKlOrDash, formatPaiseOrDash } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { MonthSummary as Summary } from '../api';

/** Display only: every figure comes from the database (total divided by total, rounded there). */
export function MonthSummary({ summary }: { summary: Summary }) {
  const s = useStyles((t) => ({ wrap: { gap: t.tokens.spacing.md } }));
  return (
    <View style={s.wrap}>
      <SummaryCard
        label="Total cost"
        amount={formatPaiseOrDash(summary.total_cost_paise)}
        amountTestID="sum-cost"
        caption="All tanker deliveries this month"
      />
      <DetailCard>
        <IconRow
          icon="truck"
          label="Total tankers"
          amount={String(summary.total_tankers)}
          amountTestID="sum-tankers"
        />
        <IconRow
          icon="water"
          label="Total delivered"
          amount={formatKlOrDash(summary.total_litres)}
          amountTestID="sum-kl"
        />
        <IconRow
          icon="cash"
          label="Average rate per tanker"
          amount={formatPaiseOrDash(summary.avg_rate_paise)}
          amountTestID="sum-average"
        />
        <IconRow
          icon="chart-line"
          label="Cost per KL"
          amount={formatPaiseOrDash(summary.cost_per_kl_paise)}
          amountTestID="sum-per-kl"
        />
      </DetailCard>
    </View>
  );
}

import { View } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { SummaryCard } from '@/components/SummaryCard';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { SpendingTotal } from '../api';
import { categoryIcon, categoryLabel } from '../categories';

/** Display only: every total is summed by the database. Categories with nothing spent are hidden. */
export function SpendingSummary({ totals }: { totals: SpendingTotal[] }) {
  const s = useStyles((t) => ({ wrap: { gap: t.tokens.spacing.md } }));
  const monthTotal = totals[0]?.month_total_paise ?? 0;
  const spent = totals.filter((t) => Number(t.total_paise) > 0);
  return (
    <View style={s.wrap}>
      <SummaryCard
        label="Total spent"
        amount={formatPaise(monthTotal)}
        amountTestID="spent-total"
        caption="Expenses and paid AMCs this month"
      />
      {spent.length > 0 ? (
        <DetailCard title="By category">
          {spent.map((t) => (
            <IconRow
              key={t.category}
              icon={categoryIcon(t.category)}
              label={categoryLabel(t.category)}
              amount={formatPaise(t.total_paise)}
              amountTestID={`total-${t.category}`}
            />
          ))}
        </DetailCard>
      ) : null}
    </View>
  );
}

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { formatKl } from '@/lib/format';

import type { MonthSummary } from '../api';

/** "17.5 KL not accounted for (7.6%)" or "Used 12 KL more than delivered". */
export function waterDifferenceText(s: MonthSummary): string {
  const diff = Number(s.water_difference_litres);
  if (diff === 0) return 'Delivered and used match';
  if (diff < 0) return `Used ${formatKl(-diff)} more than delivered`;
  const pct = s.water_difference_pct === null ? '' : ` (${s.water_difference_pct}%)`;
  return `${formatKl(diff)} not accounted for${pct}`;
}

/** Water delivered by tankers compared with water used by all flats. */
export function WaterBalanceCard({ summary }: { summary: MonthSummary }) {
  return (
    <DetailCard title="Water">
      <IconRow
        icon="truck"
        label="Delivered by tankers"
        amount={formatKl(summary.delivered_litres)}
      />
      <IconRow icon="water" label="Used by all flats" amount={formatKl(summary.used_litres)} />
      <IconRow icon="water-alert" label={waterDifferenceText(summary)} testID="water-difference" />
    </DetailCard>
  );
}

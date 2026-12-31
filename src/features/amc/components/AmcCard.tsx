import { View } from 'react-native';

import { IconRow } from '@/components/IconRow';
import { StatusChip, type ChipTone } from '@/components/StatusChip';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { AmcRow, AmcStatus } from '../api';
import { shortDate } from '../term';

const STATUS: Record<AmcStatus, { label: string; tone: ChipTone }> = {
  upcoming: { label: 'Upcoming', tone: 'info' },
  active: { label: 'Active', tone: 'ok' },
  ending_soon: { label: 'Ending soon', tone: 'warn' },
  ended: { label: 'Ended', tone: 'neutral' },
};

export function statusLabel(row: Pick<AmcRow, 'status' | 'days_left'>): string {
  return row.status === 'ending_soon'
    ? `Ending soon · ${row.days_left} ${row.days_left === 1 ? 'day' : 'days'} left`
    : STATUS[row.status].label;
}

/** One contract: vendor, term, amount, time status and paid status (always as text, not colour). */
export function AmcCard({ row, onPress }: { row: AmcRow; onPress?: () => void }) {
  const s = useStyles((t) => ({ chips: { flexDirection: 'row', flexWrap: 'wrap' } }));
  return (
    <IconRow
      icon={row.amc_type === 'lift' ? 'elevator' : 'engine'}
      label={row.vendor}
      meta={`${shortDate(row.start_date)} – ${shortDate(row.end_date)}`}
      amount={formatPaise(row.amount_paise)}
      extra={
        <View style={s.chips}>
          <StatusChip
            tone={STATUS[row.status].tone}
            label={statusLabel(row)}
            testID={`status-${row.id}`}
          />
          {row.paid_on ? (
            <StatusChip
              tone="ok"
              label={`Paid on ${shortDate(row.paid_on)}`}
              testID={`paid-${row.id}`}
            />
          ) : (
            <StatusChip tone="warn" label="Unpaid" testID={`paid-${row.id}`} />
          )}
        </View>
      }
      onPress={onPress}
      accessibilityLabel={`${row.amc_type === 'lift' ? 'Lift' : 'Generator'} AMC with ${row.vendor}`}
      testID={`amc-${row.id}`}
    />
  );
}

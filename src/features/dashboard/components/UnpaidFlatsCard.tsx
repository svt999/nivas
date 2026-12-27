import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { billStatusLabel, billStatusTone, type BillStatus } from '@/features/payments/status';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { MonthSummary } from '../api';

/** Flats whose bill for the month still has money due. */
export function UnpaidFlatsCard({ flats }: { flats: MonthSummary['unpaid_flats'] }) {
  const s = useStyles((t) => ({ note: { ...t.tokens.type.body, color: t.tokens.colors.text } }));
  return (
    <DetailCard title={`Unpaid flats (${flats.length})`} testID="unpaid-flats">
      {flats.length === 0 ? (
        <Text style={s.note}>Every bill for this month is paid.</Text>
      ) : (
        flats.map((f) => (
          <IconRow
            key={f.flat_id}
            icon="home"
            label={f.flat_number}
            amount={formatPaise(f.due_paise)}
            chip={
              <StatusChip
                label={billStatusLabel(f.status as BillStatus, f.due_paise)}
                tone={billStatusTone(f.status as BillStatus)}
              />
            }
            testID={`unpaid-${f.flat_number}`}
          />
        ))
      )}
    </DetailCard>
  );
}

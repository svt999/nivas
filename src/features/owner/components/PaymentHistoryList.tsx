import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { paymentStatusLabel, paymentStatusTone } from '@/features/payments/status';
import { monthLabel } from '@/features/tankers/month';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { PaymentHistoryRow } from '../api';

export function methodText(p: Pick<PaymentHistoryRow, 'method' | 'upi_ref'>): string {
  return p.method === 'cash' ? 'Cash' : `UPI · ${p.upi_ref ?? ''}`;
}

/** The owner's own payments, newest first, with the reason when one was rejected. */
export function PaymentHistoryList({ rows }: { rows: PaymentHistoryRow[] }) {
  const s = useStyles((t) => ({
    reason: { ...t.tokens.type.secondary, color: t.tokens.colors.bad },
    empty: { ...t.tokens.type.body, color: t.tokens.colors.muted },
  }));
  if (rows.length === 0) return <Text style={s.empty}>{"You haven't made any payments yet."}</Text>;
  return (
    <DetailCard>
      {rows.map((p) => (
        <IconRow
          key={p.id}
          icon={p.method === 'cash' ? 'cash' : 'bank-transfer'}
          label={`${p.flat_number} · ${monthLabel(p.billing_month)} bill`}
          meta={`${p.paid_on} · ${methodText(p)}`}
          amount={formatPaise(p.amount_paise)}
          chip={
            <StatusChip tone={paymentStatusTone(p.status)} label={paymentStatusLabel(p.status)} />
          }
          extra={p.reason ? <Text style={s.reason}>{`Reason: ${p.reason}`}</Text> : undefined}
          testID={`history-${p.id}`}
        />
      ))}
    </DetailCard>
  );
}

import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { formatKl, formatLitres, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { OwnBill } from '@/features/billing/api';

import type { OwnerBillRow } from '../api';

type Props = {
  rows: OwnerBillRow[];
  /** The caller's own bills (my_flat_bills). They win over the block figures on the own card. */
  ownBills?: OwnBill[];
  /** Download statement for one of the caller's own flats. */
  onStatement?: (flatId: string, flatNumber: string) => void;
  /** Flat number currently being prepared, to show a busy button. */
  preparing?: string | null;
};

export function usageText(litres: number): string {
  return `${formatLitres(litres)} · ${formatKl(litres)}`;
}

/** Every flat's bill for the month: flat number and figures only (no names or contacts). */
export function OwnerBillsList({ rows, ownBills, onStatement, preparing }: Props) {
  const s = useStyles((t) => ({
    wrap: { gap: t.tokens.spacing.md },
    empty: { ...t.tokens.type.body, color: t.tokens.colors.muted },
    lines: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  if (rows.length === 0) {
    return <Text style={s.empty}>No bills have been generated for this month yet.</Text>;
  }
  const mine = rows.filter((r) => r.is_mine);
  // A rented flat's earlier bills belong to someone else, so they have no card.
  const cards = mine
    .filter((r) => r.own_flat_id)
    .map((r) => {
      const own = ownBills?.find((b) => b.flat_id === r.own_flat_id);
      return {
        ...r,
        fixed: own ? own.fixed_maintenance_paise : r.fixed_maintenance_paise,
        total: own ? own.total_paise : r.total_paise,
      };
    });
  const others = rows.filter((r) => !r.is_mine);
  return (
    <View style={s.wrap}>
      {cards.map((r) => (
        <DetailCard
          key={r.flat_number}
          title={`Your flat · ${r.flat_number}`}
          testID={`own-${r.flat_number}`}
        >
          <IconRow
            icon="water"
            label={`Water · ${usageText(r.litres_used)}`}
            amount={formatPaise(r.water_charge_paise)}
          />
          {r.fixed !== null ? (
            <IconRow icon="home-city" label="Maintenance" amount={formatPaise(r.fixed)} />
          ) : null}
          <IconRow
            icon="receipt"
            label={r.fixed === null ? 'Your part: water' : 'Total'}
            amount={formatPaise(r.total)}
          />
          {onStatement && r.own_flat_id ? (
            <OutlinedButton
              icon="file-pdf-box"
              loading={preparing === r.flat_number}
              disabled={!!preparing}
              onPress={() => onStatement(r.own_flat_id as string, r.flat_number)}
              testID={`statement-${r.flat_number}`}
            >
              Download statement
            </OutlinedButton>
          ) : null}
        </DetailCard>
      ))}
      <DetailCard title={`All flats (${rows.length})`}>
        {[...mine, ...others].map((r) => (
          <IconRow
            key={r.flat_number}
            icon="home"
            label={r.flat_number}
            meta={usageText(r.litres_used)}
            amount={formatPaise(r.total_paise)}
            chip={r.is_mine ? <StatusChip tone="info" label="You" /> : undefined}
            extra={
              <Text style={s.lines}>
                {`Water ${formatPaise(r.water_charge_paise)} + maintenance ${formatPaise(r.fixed_maintenance_paise)}`}
              </Text>
            }
            testID={`flat-${r.flat_number}`}
          />
        ))}
      </DetailCard>
    </View>
  );
}

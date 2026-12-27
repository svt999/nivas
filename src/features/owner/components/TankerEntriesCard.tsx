import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import type { DeliveryRow } from '@/features/tankers/api';
import { DeliveryListItem } from '@/features/tankers/components/DeliveryListItem';
import { formatPaiseOrDash } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { OwnerAccounts } from '../api';

type Props = {
  accounts: Pick<OwnerAccounts, 'tanker_count' | 'avg_rate_paise' | 'cost_per_kl_paise'>;
  deliveries: DeliveryRow[];
};

/** Tanker figures from the database plus each delivery by date (read-only). */
export function TankerEntriesCard({ accounts, deliveries }: Props) {
  const s = useStyles((t) => ({
    empty: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  return (
    <DetailCard title="Water tankers" testID="owner-tankers">
      <IconRow icon="truck" label="Tankers" amount={String(accounts.tanker_count)} />
      <IconRow
        icon="cash"
        label="Average rate per tanker"
        amount={formatPaiseOrDash(accounts.avg_rate_paise)}
      />
      <IconRow
        icon="water"
        label="Cost per KL"
        amount={formatPaiseOrDash(accounts.cost_per_kl_paise)}
      />
      {deliveries.length === 0 ? (
        <Text style={s.empty}>No tanker deliveries this month.</Text>
      ) : (
        deliveries.map((d) => <DeliveryListItem key={d.id} delivery={d} />)
      )}
    </DetailCard>
  );
}

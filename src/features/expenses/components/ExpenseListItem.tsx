import { Text } from 'react-native-paper';

import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { SpendingItem } from '../api';
import { categoryIcon, categoryLabel } from '../categories';

/** One spending line: an expense, or a paid AMC (marked with a chip). Display only. */
export function ExpenseListItem({ item, onPress }: { item: SpendingItem; onPress?: () => void }) {
  const s = useStyles((t) => ({
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  const meta = [item.item_date, item.vendor, item.receipt_path ? 'Receipt attached' : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <IconRow
      icon={categoryIcon(item.category)}
      label={categoryLabel(item.category)}
      meta={meta}
      amount={formatPaise(item.amount_paise)}
      chip={item.source === 'amc' ? <StatusChip tone="info" label="AMC" /> : undefined}
      extra={item.note ? <Text style={s.note}>{item.note}</Text> : undefined}
      onPress={onPress}
      accessibilityLabel={`${categoryLabel(item.category)}, ${formatPaise(item.amount_paise)}, ${item.item_date}`}
      testID={`spending-${item.item_id}`}
    />
  );
}

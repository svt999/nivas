import { Text } from 'react-native-paper';

import { IconRow } from '@/components/IconRow';
import { formatKl, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { DeliveryRow } from '../api';

/** One delivery: date, count × rate, capacity, vendor and note. Display only (no client maths). */
export function DeliveryListItem({
  delivery,
  onPress,
}: {
  delivery: DeliveryRow;
  onPress?: () => void;
}) {
  const s = useStyles((t) => ({
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  return (
    <IconRow
      icon="truck"
      label={`${delivery.delivery_date}  ·  ${delivery.tanker_count} × ${formatPaise(delivery.rate_paise)}`}
      meta={`${formatKl(delivery.capacity_litres)} each · ${delivery.vendor}`}
      extra={delivery.note ? <Text style={s.note}>{delivery.note}</Text> : undefined}
      onPress={onPress}
      testID={`delivery-${delivery.id}`}
    />
  );
}

import { Text } from 'react-native-paper';

import { IconRow } from '@/components/IconRow';
import { formatKl, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { DeliveryRow } from '../api';

/** One delivery: date, count × rate, capacity, vendor and note. Display only (no client maths). */
export function DeliveryListItem({
  delivery,
  onPress,
  enteredBy,
}: {
  delivery: DeliveryRow;
  onPress?: () => void;
  /** Feature 014: name of the person who last entered or changed it. */
  enteredBy?: string | null;
}) {
  const s = useStyles((t) => ({
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  return (
    <IconRow
      icon="truck"
      label={`${delivery.delivery_date}  ·  ${delivery.tanker_count} × ${formatPaise(delivery.rate_paise)}`}
      meta={`${formatKl(delivery.capacity_litres)} each · ${delivery.vendor}`}
      extra={
        delivery.note || enteredBy ? (
          <>
            {delivery.note ? <Text style={s.note}>{delivery.note}</Text> : null}
            {enteredBy ? (
              <Text style={s.note} testID={`entered-by-${delivery.id}`}>
                Entered by {enteredBy}
              </Text>
            ) : null}
          </>
        ) : undefined
      }
      onPress={onPress}
      testID={`delivery-${delivery.id}`}
    />
  );
}

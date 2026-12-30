import { View } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { useStyles } from '@/theme/useAppTheme';

import type { DeliveryRow, MonthSummary as Summary } from '../api';
import { DeliveryListItem } from './DeliveryListItem';
import { MonthSummary } from './MonthSummary';

type Props = {
  summary: Summary;
  deliveries: DeliveryRow[];
  onOpenDelivery?: (delivery: DeliveryRow) => void;
  /** Feature 014: name lookup for "Entered by". */
  nameOf?: (userId: string | null) => string | null;
};

/** The month's running summary and the date-ordered delivery list (display only). */
export function MonthContent({ summary, deliveries, onOpenDelivery, nameOf }: Props) {
  const s = useStyles((t) => ({
    wrap: { gap: t.tokens.spacing.md },
    empty: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text, textAlign: 'center' },
  }));
  return (
    <View style={s.wrap}>
      <MonthSummary summary={summary} />
      {deliveries.length === 0 ? (
        <Text style={s.empty} testID="empty">
          No deliveries recorded this month.
        </Text>
      ) : (
        <DetailCard title="Deliveries">
          {deliveries.map((d) => (
            <DeliveryListItem
              key={d.id}
              delivery={d}
              enteredBy={nameOf ? nameOf(d.updated_by ?? d.created_by ?? null) : null}
              onPress={onOpenDelivery ? () => onOpenDelivery(d) : undefined}
            />
          ))}
        </DetailCard>
      )}
    </View>
  );
}

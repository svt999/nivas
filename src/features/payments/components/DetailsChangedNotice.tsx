import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useStyles } from '@/theme/useAppTheme';

/** Owner notice after the block's payment details change; shown until dismissed (FR-018). */
export function DetailsChangedNotice({
  onDismiss,
  onView,
  dismissing,
}: {
  onDismiss: () => void;
  onView?: () => void;
  dismissing?: boolean;
}) {
  const s = useStyles((t) => ({
    body: {
      ...t.tokens.type.body,
      color: t.tokens.colors.text,
      marginVertical: t.tokens.spacing.sm,
    },
  }));
  return (
    <DetailCard title="Payment details changed" testID="details-changed-notice">
      <Text style={s.body}>
        Your block admin changed the bank or UPI details. Check them before your next payment.
      </Text>
      {onView ? (
        <OutlinedButton onPress={onView} testID="details-changed-view">
          View details
        </OutlinedButton>
      ) : null}
      <OutlinedButton onPress={onDismiss} disabled={dismissing} testID="details-changed-ok">
        OK
      </OutlinedButton>
    </DetailCard>
  );
}

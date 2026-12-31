import { AppMessage } from '@/components/AppMessage';
import { OutlinedButton } from '@/components/OutlinedButton';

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
  return (
    <AppMessage
      type="warning"
      closable={false}
      title="Payment details changed"
      text="Your block admin changed the bank or UPI details. Check them before your next payment."
      testID="details-changed-notice"
    >
      {onView ? (
        <OutlinedButton onPress={onView} testID="details-changed-view">
          View details
        </OutlinedButton>
      ) : null}
      <OutlinedButton onPress={onDismiss} disabled={dismissing} testID="details-changed-ok">
        OK
      </OutlinedButton>
    </AppMessage>
  );
}

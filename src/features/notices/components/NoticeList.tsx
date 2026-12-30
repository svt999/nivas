import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { OutlinedButton } from '@/components/OutlinedButton';
import { formatDisplayDate } from '@/lib/dates';
import { useStyles } from '@/theme/useAppTheme';

import type { Notice } from '../api';

/** Reminder, transfer outcome and "new admin" notices, each with Dismiss (feature 013). */
export function NoticeList({
  notices,
  onDismiss,
  onDismissAll,
  dismissing,
}: {
  notices: Notice[];
  onDismiss: (id: string) => void;
  /** Feature 014: shown when there are more than 3 notices. */
  onDismissAll?: () => void;
  dismissing?: boolean;
}) {
  const s = useStyles((t) => ({
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
    meta: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  if (notices.length === 0) return null;
  return (
    <>
      {onDismissAll && notices.length > 3 ? (
        <OutlinedButton
          icon="check-all"
          onPress={onDismissAll}
          disabled={dismissing}
          testID="notice-dismiss-all"
        >
          {`Dismiss all ${notices.length}`}
        </OutlinedButton>
      ) : null}
      {notices.map((n) => (
        <DetailCard key={n.id} title={n.title}>
          <Text style={s.body}>{n.body}</Text>
          <Text style={s.meta}>{formatDisplayDate(n.created_at.slice(0, 10))}</Text>
          <OutlinedButton
            onPress={() => onDismiss(n.id)}
            disabled={dismissing}
            accessibilityLabel={`Dismiss: ${n.title}`}
            testID={`notice-dismiss-${n.id}`}
          >
            Dismiss
          </OutlinedButton>
        </DetailCard>
      ))}
    </>
  );
}

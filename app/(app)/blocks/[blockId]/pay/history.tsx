import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { useTopBar } from '@/components/TopBarContext';
import { useMyPaymentHistory } from '@/features/owner/api';
import { PaymentHistoryList } from '@/features/owner/components/PaymentHistoryList';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** My payments: the owner's own payments in this block across months. */
export default function PaymentHistoryScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const history = useMyPaymentHistory(blockId);
  useTopBar({ title: 'My payments' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (history.isPending) return <CenteredMessage loading />;
  if (history.isError) {
    return <CenteredMessage error title="Couldn't load" body={userMessage(history.error)} />;
  }
  return (
    <ScrollView contentContainerStyle={s.content}>
      <PaymentHistoryList rows={history.data} />
    </ScrollView>
  );
}

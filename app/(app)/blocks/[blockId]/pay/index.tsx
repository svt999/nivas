import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useTopBar } from '@/components/TopBarContext';
import {
  useAckPaymentDetails,
  useMyBillPayments,
  usePaymentDetails,
  usePaymentDetailsNotice,
} from '@/features/payments/api';
import { BillPaymentCard } from '@/features/payments/components/BillPaymentCard';
import { DetailsChangedNotice } from '@/features/payments/components/DetailsChangedNotice';
import { PaymentDetailsCard } from '@/features/payments/components/PaymentDetailsCard';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Owner: each owned flat's latest bill with Pay via UPI and I have paid, plus the details to pay to. */
export default function PayScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const bills = useMyBillPayments(blockId);
  const details = usePaymentDetails(blockId);
  const notice = usePaymentDetailsNotice(blockId);
  const ack = useAckPaymentDetails(blockId);
  useTopBar({ title: 'Pay' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (bills.isPending || details.isPending) return <CenteredMessage loading />;
  if (bills.isError)
    return <CenteredMessage error title="Couldn't load" body={userMessage(bills.error)} />;
  if (!bills.data || bills.data.length === 0) {
    return (
      <CenteredMessage
        title="No bill yet"
        body="Your bill will appear here once your block admin generates it."
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content}>
      {notice.data ? (
        <DetailsChangedNotice onDismiss={() => ack.mutate()} dismissing={ack.isPending} />
      ) : null}
      {bills.data.map((bill) => (
        <BillPaymentCard
          key={bill.bill_id}
          bill={bill}
          details={details.data ?? null}
          onReport={() =>
            router.push(`/blocks/${blockId}/pay/report?billId=${bill.bill_id}` as never)
          }
        />
      ))}
      <OutlinedButton
        icon="history"
        onPress={() => router.push(`/blocks/${blockId}/pay/history` as never)}
        testID="pay-history"
      >
        My payments
      </OutlinedButton>
      {details.data ? <PaymentDetailsCard details={details.data} /> : null}
    </ScrollView>
  );
}

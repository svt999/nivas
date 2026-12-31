import { Image, View } from 'react-native';
import { Text } from 'react-native-paper';

import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusChip } from '@/components/StatusChip';
import { shortDate } from '@/features/amc/term';
import { monthLabel } from '@/features/tankers/month';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { SCREENSHOT_BUCKET, useSignedUrl, type WaitingPayment } from '../api';
import { partyText } from '../payer';

type Props = {
  item: WaitingPayment;
  onVerify: () => void;
  onReject: () => void;
  verifying?: boolean;
};

/** One owner report for the admin to check against the bank statement: Verify or Reject. */
export function WaitingPaymentItem({ item, onVerify, onReject, verifying }: Props) {
  const shot = useSignedUrl(SCREENSHOT_BUCKET, item.screenshot_path);
  const s = useStyles((t) => ({
    card: {
      backgroundColor: t.tokens.colors.card,
      borderRadius: t.tokens.radius.card,
      padding: t.tokens.spacing.lg,
      gap: t.tokens.spacing.xs,
    },
    title: { ...t.tokens.type.title, color: t.tokens.colors.text, fontWeight: '600' },
    line: { ...t.tokens.type.body, color: t.tokens.colors.text },
    shot: {
      width: t.tokens.size.receiptPreview,
      height: t.tokens.size.receiptPreview,
      borderRadius: t.tokens.radius.input,
    },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
  }));
  const differs = Number(item.amount_paise) !== Number(item.party_amount_paise);

  return (
    <View style={s.card} testID={`waiting-${item.payment_id}`}>
      <Text style={s.title}>
        {item.flat_number} · {monthLabel(item.billing_month)}
      </Text>
      <Text style={s.line}>
        Paid {formatPaise(item.amount_paise)} of {formatPaise(item.party_amount_paise)}
      </Text>
      {differs ? <StatusChip tone="warn" label="Amount differs from the bill" /> : null}
      <Text style={s.line}>From {partyText(item.party, item.payer_name)}</Text>
      <Text style={s.line}>Reference {item.upi_ref}</Text>
      <Text style={s.line}>Paid on {shortDate(item.paid_on)}</Text>
      {shot.data ? (
        <Image
          source={{ uri: shot.data }}
          style={s.shot}
          resizeMode="contain"
          accessibilityLabel={`Payment screenshot for ${item.flat_number}`}
        />
      ) : null}
      <View style={s.row}>
        <PrimaryButton
          icon="check"
          onPress={onVerify}
          loading={verifying}
          disabled={verifying}
          testID={`verify-${item.payment_id}`}
        >
          Verify
        </PrimaryButton>
        <OutlinedButton icon="close" onPress={onReject} testID={`reject-${item.payment_id}`}>
          Reject
        </OutlinedButton>
      </View>
    </View>
  );
}

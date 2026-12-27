import { Image } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { useStyles } from '@/theme/useAppTheme';

import { QR_BUCKET, useSignedUrl, type PaymentDetails } from '../api';

/** Read-only payment details with the QR code, for owners (and as the fallback to the UPI link). */
export function PaymentDetailsCard({ details }: { details: PaymentDetails }) {
  const qr = useSignedUrl(QR_BUCKET, details.qr_path);
  const s = useStyles((t) => ({
    qr: {
      width: t.tokens.size.receiptPreview,
      height: t.tokens.size.receiptPreview,
      alignSelf: 'center',
      marginVertical: t.tokens.spacing.sm,
    },
    hint: { ...t.tokens.type.secondary, color: t.tokens.colors.text, textAlign: 'center' },
  }));
  return (
    <DetailCard title="Pay to" testID="payment-details-card">
      {qr.data ? (
        <>
          <Image
            source={{ uri: qr.data }}
            style={s.qr}
            resizeMode="contain"
            accessibilityLabel="UPI QR code"
            testID="qr-image"
          />
          <Text style={s.hint}>Scan with any UPI app if the button does not open one.</Text>
        </>
      ) : null}
      <IconRow icon="at" label="UPI ID" meta={details.upi_id} testID="details-upi" />
      <IconRow icon="account" label="Account name" meta={details.account_name} />
      <IconRow icon="bank" label="Bank" meta={details.bank_name} />
      <IconRow icon="numeric" label="Account number" meta={details.account_number} />
      <IconRow icon="barcode" label="IFSC" meta={details.ifsc} />
    </DetailCard>
  );
}

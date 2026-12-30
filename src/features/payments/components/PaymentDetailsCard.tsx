import { Image } from 'react-native';
import { Text } from 'react-native-paper';

import { CopyField } from '@/components/CopyField';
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
      <CopyField label="UPI ID" value={details.upi_id} testID="details-upi" />
      {details.payment_mobile ? (
        <CopyField
          label="Payment mobile number"
          value={details.payment_mobile}
          testID="details-mobile"
        />
      ) : null}
      <IconRow icon="account" label="Account name" meta={details.account_name} />
      <IconRow icon="bank" label="Bank" meta={details.bank_name} />
      <CopyField label="Account number" value={details.account_number} testID="details-account" />
      <IconRow icon="barcode" label="IFSC" meta={details.ifsc} />
    </DetailCard>
  );
}

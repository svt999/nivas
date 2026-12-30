import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { useTopBar } from '@/components/TopBarContext';
import { shortDate } from '@/features/amc/term';
import {
  PhotoUploadError,
  QR_BUCKET,
  usePaymentDetails,
  usePaymentDetailsHistory,
  useSavePaymentDetails,
  useSignedUrl,
  type DetailsHistoryRow,
} from '@/features/payments/api';
import { PaymentDetailsCard } from '@/features/payments/components/PaymentDetailsCard';
import { PaymentDetailsForm } from '@/features/payments/components/PaymentDetailsForm';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { displayPerson } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

const FIELD_LABELS: Record<string, string> = {
  account_name: 'Account name',
  bank_name: 'Bank',
  account_number: 'Account number',
  ifsc: 'IFSC',
  upi_id: 'UPI ID',
  payment_mobile: 'Payment mobile number',
  qr_path: 'QR code',
};

function changeText(row: DetailsHistoryRow): string {
  if (row.action === 'insert') return 'Payment details added';
  const keys = Object.keys(row.new_values ?? {}).filter((k) => FIELD_LABELS[k]);
  return keys
    .map((k) => {
      if (k === 'qr_path') return 'QR code changed';
      const from = String(row.old_values?.[k] ?? '–');
      const to = String(row.new_values?.[k] ?? '–');
      return `${FIELD_LABELS[k]}: ${from} → ${to}`;
    })
    .join('\n');
}

/** Admin: bank/UPI details and QR, with change history. Owners: read-only view. */
export default function PaymentDetailsScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const access = useBlockAccess(blockId);
  const details = usePaymentDetails(blockId);
  const qrUrl = useSignedUrl(QR_BUCKET, details.data?.qr_path);
  const history = usePaymentDetailsHistory(blockId, !!access?.isAdmin);
  const save = useSavePaymentDetails(access?.apartmentId ?? '', blockId, details.data);
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  useTopBar({ title: 'Payment details' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    ok: { ...t.tokens.type.body, color: t.tokens.colors.ok },
  }));

  if (!access)
    return <CenteredMessage title="No access" body="You are not a member of this block." />;
  if (details.isPending) return <CenteredMessage loading />;
  if (details.isError)
    return <CenteredMessage title="Couldn't load" body={userMessage(details.error)} />;

  if (!access.isAdmin) {
    return details.data ? (
      <ScrollView contentContainerStyle={s.content}>
        <PaymentDetailsCard details={details.data} />
      </ScrollView>
    ) : (
      <CenteredMessage
        title="Not added yet"
        body="Payment details have not been added yet. Please contact your block admin."
      />
    );
  }

  const d = details.data;
  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <PaymentDetailsForm
          // Re-mount once the signed QR URL arrives so the preview shows it.
          key={`${d?.changed_at ?? 'new'}-${qrUrl.data ? 'qr' : 'noqr'}`}
          defaults={{
            accountName: d?.account_name ?? '',
            bankName: d?.bank_name ?? '',
            accountNumber: d?.account_number ?? '',
            ifsc: d?.ifsc ?? '',
            upiId: d?.upi_id ?? '',
            paymentMobile: d?.payment_mobile ?? '',
          }}
          existingQr={d?.qr_path ? { path: d.qr_path, url: qrUrl.data ?? null } : null}
          submitting={save.isPending}
          serverError={serverError}
          uploadFailed={uploadFailed}
          onSubmit={async (input) => {
            setServerError(null);
            setUploadFailed(false);
            setSaved(false);
            try {
              await save.mutateAsync(input);
              setSaved(true);
            } catch (e) {
              setUploadFailed(e instanceof PhotoUploadError);
              setServerError(e instanceof PhotoUploadError ? e.message : userMessage(e));
            }
          }}
        />
        {saved ? (
          <Text style={s.ok} testID="details-saved">
            Saved. Owners will see a notice that the details changed.
          </Text>
        ) : null}
      </DetailCard>
      {history.data && history.data.length > 0 ? (
        <DetailCard title="Change history">
          {history.data.map((row, i) => (
            <IconRow
              key={`${row.changed_at}-${i}`}
              icon="history"
              label={changeText(row)}
              meta={`${shortDate(row.changed_at.slice(0, 10))} · ${displayPerson(row.actor_email, 'Unknown')}`}
              testID={`history-${i}`}
            />
          ))}
        </DetailCard>
      ) : null}
    </ScrollView>
  );
}

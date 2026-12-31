import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { todayString } from '@/features/amc/term';
import { PhotoUploadError, useMyBillPayments, useSubmitPayment } from '@/features/payments/api';
import { paidByText } from '@/features/payments/payer';
import { ReportPaymentForm } from '@/features/payments/components/ReportPaymentForm';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { monthLabel } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { paiseToRupeeInput } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

/** Owner: "I have paid" for one bill. */
export default function ReportPaymentScreen() {
  const { blockId, billId } = useLocalSearchParams<{ blockId: string; billId: string }>();
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const bills = useMyBillPayments(blockId);
  const submit = useSubmitPayment(access?.apartmentId ?? '', blockId);
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const bill = bills.data?.find((b) => b.bill_id === billId);
  useTopBar({
    title: bill ? `I have paid · ${bill.flat_number}` : 'I have paid',
    month: bill ? monthLabel(bill.billing_month) : undefined,
  });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (bills.isPending) return <CenteredMessage loading />;
  if (!bill)
    return <CenteredMessage error title="Bill not found" body="Go back and choose your bill." />;

  if (!bill.can_pay)
    return (
      <CenteredMessage title={paidByText(bill)} body="You can see this bill, but not pay it." />
    );

  const today = todayString();
  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <ReportPaymentForm
          today={today}
          defaults={{ amount: paiseToRupeeInput(bill.due_paise), paidOn: today, upiRef: '' }}
          submitting={submit.isPending}
          serverError={serverError}
          uploadFailed={uploadFailed}
          onSubmit={async (values, screenshot) => {
            setServerError(null);
            setUploadFailed(false);
            try {
              await submit.mutateAsync({
                billId: bill.bill_id,
                flatId: bill.flat_id,
                values,
                screenshot,
              });
              router.back();
            } catch (e) {
              setUploadFailed(e instanceof PhotoUploadError);
              setServerError(e instanceof PhotoUploadError ? e.message : userMessage(e));
            }
          }}
        />
      </DetailCard>
    </ScrollView>
  );
}

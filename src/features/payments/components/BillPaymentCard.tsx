import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Text } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { DetailCard } from '@/components/DetailCard';

import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { shortDate } from '@/features/amc/term';
import { monthLabel } from '@/features/tankers/month';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { BillPayment, PaymentDetails } from '../api';
import { billCaption, paidByText, partyText } from '../payer';
import { billStatusLabel, billStatusTone, paymentStatusLabel, paymentStatusTone } from '../status';
import { launchUpiApp, upiLink, upiNote } from '../upi';

type Props = {
  bill: BillPayment;
  details: PaymentDetails | null;
  onReport: () => void;
  /** Injected for tests; defaults to Expo/React Native Linking. */
  openUrl?: (url: string) => Promise<unknown>;
};

export const NO_UPI_APP =
  "Couldn't open a UPI app. Scan the QR code or pay to the UPI ID below, then tap I have paid.";

/** One flat's bill: amount due, status, Pay via UPI, I have paid, and its payment history. */
export function BillPaymentCard({ bill, details, onReport, openUrl = Linking.openURL }: Props) {
  const [openError, setOpenError] = useState<string | null>(null);
  const s = useStyles((t) => ({
    wrap: { gap: t.tokens.spacing.sm },
    note: { ...t.tokens.type.body, color: t.tokens.colors.text },
    reason: { ...t.tokens.type.secondary, color: t.tokens.colors.bad },
  }));

  const due = Number(bill.due_paise) > 0;
  const canPay = bill.can_pay && due && bill.status !== 'waiting';
  const label = billStatusLabel(bill.status, bill.due_paise, bill.paid_by_cash);

  const pay = async () => {
    if (!details) return;
    setOpenError(null);
    const url = upiLink(details, bill.upi_amount, upiNote(bill.flat_number, bill.billing_month));
    try {
      await launchUpiApp(url, Platform.OS === 'web', openUrl, (target) => {
        window.location.href = target;
      });
    } catch {
      setOpenError(NO_UPI_APP);
    }
  };

  return (
    <View style={s.wrap} testID={`bill-${bill.flat_number}`}>
      <SummaryCard
        label={`${bill.flat_number} · ${monthLabel(bill.billing_month)}`}
        amount={formatPaise(bill.due_paise)}
        caption={billCaption(bill)}
        chip={<StatusChip label={label} tone={billStatusTone(bill.status)} testID="bill-status" />}
      />
      {bill.status === 'rejected' && bill.latest_reason ? (
        <Text style={s.reason} testID="rejection-reason">
          Rejected: {bill.latest_reason}
        </Text>
      ) : null}
      {bill.status === 'waiting' ? (
        <Text style={s.note}>
          {bill.can_pay
            ? 'Your payment is waiting for the admin to check it.'
            : 'A payment is waiting for the admin to check it.'}
        </Text>
      ) : null}
      {!bill.can_pay ? (
        <Text style={s.note} testID="paid-by">
          {paidByText(bill)}
        </Text>
      ) : null}
      {canPay && details ? (
        <>
          <PrimaryButton icon="cellphone" onPress={() => void pay()} testID="pay-upi">
            Pay via UPI
          </PrimaryButton>
          <AppMessage type="error" text={openError} testID="upi-open-error" />
          <OutlinedButton icon="check" onPress={onReport} testID="report-paid">
            I have paid
          </OutlinedButton>
        </>
      ) : null}
      {canPay && !details ? (
        <Text style={s.note} testID="no-details">
          Payment details have not been added yet. Please contact your block admin.
        </Text>
      ) : null}
      {bill.payments.length > 0 ? (
        <DetailCard title="Payments">
          {bill.payments.map((p) => (
            <IconRow
              key={p.id}
              icon={p.method === 'cash' ? 'cash' : 'cellphone'}
              label={`${p.method === 'cash' ? 'Cash' : 'UPI'} · ${shortDate(p.paid_on)}`}
              meta={
                [
                  bill.payer !== 'owner' && p.party ? partyText(p.party, p.payer_name) : null,
                  p.reason ? `Reason: ${p.reason}` : p.upi_ref,
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              amount={formatPaise(p.amount_paise)}
              chip={
                <StatusChip
                  label={paymentStatusLabel(p.status)}
                  tone={paymentStatusTone(p.status)}
                />
              }
              testID={`payment-${p.id}`}
            />
          ))}
        </DetailCard>
      ) : null}
    </View>
  );
}

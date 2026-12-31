import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import type {
  BillPayment,
  OverviewRow,
  PaymentDetails,
  WaitingPayment,
} from '@/features/payments/api';
import { BillPaymentCard, NO_UPI_APP } from '@/features/payments/components/BillPaymentCard';
import { CashDialog } from '@/features/payments/components/CashDialog';
import { ChangePayerDialog } from '@/features/payments/components/ChangePayerDialog';
import { PaymentDetailsCard } from '@/features/payments/components/PaymentDetailsCard';
import { PaymentDetailsForm } from '@/features/payments/components/PaymentDetailsForm';
import { ReasonDialog } from '@/features/payments/components/ReasonDialog';
import { ReportPaymentForm } from '@/features/payments/components/ReportPaymentForm';
import { WaitingPaymentItem } from '@/features/payments/components/WaitingPaymentItem';
import { canChangePayer, cashParties } from '@/features/payments/payer';

import { pickDate, renderWithProviders } from '../../testUtils';

jest.mock('@/lib/photos', () => ({ pickPhoto: jest.fn(async () => null) }));
jest.mock('@/features/payments/api', () => ({
  ...jest.requireActual('@/features/payments/api'),
  useSignedUrl: () => ({ data: undefined }),
}));

const details: PaymentDetails = {
  block_id: 'b1',
  apartment_id: 'x',
  account_name: 'Block A Association',
  bank_name: 'SBI',
  account_number: '00123456789',
  ifsc: 'SBIN0001234',
  upi_id: 'blocka@sbi',
  qr_path: null,
  payment_mobile: '9876543210',
  changed_at: '2026-12-01T00:00:00Z',
};

const bill = (over: Partial<BillPayment> = {}): BillPayment => ({
  bill_id: 'bill1',
  flat_id: 'f1',
  flat_number: 'A-101',
  billing_month: '2026-11-01',
  total_paise: 310000,
  verified_paise: 0,
  due_paise: 310000,
  upi_amount: '3100.00',
  status: 'unpaid',
  latest_reason: null,
  paid_by_cash: false,
  payments: [],
  bill_total_paise: 310000,
  payer: 'owner',
  party: 'owner',
  can_pay: true,
  payer_name: 'Asha',
  ...over,
});

describe('BillPaymentCard', () => {
  it('opens the UPI app with the amount and note filled in', async () => {
    const openUrl = jest.fn(async () => true);
    await renderWithProviders(
      <BillPaymentCard bill={bill()} details={details} onReport={jest.fn()} openUrl={openUrl} />,
    );
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹3,100');
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Unpaid');
    await fireEvent.press(screen.getByTestId('pay-upi'));
    expect(openUrl).toHaveBeenCalledWith(
      'upi://pay?pa=blocka%40sbi&pn=Block%20A%20Association&am=3100.00&cu=INR&tn=A-101%20Nov%202026%20maintenance',
    );
  });

  it('explains the QR fallback when no UPI app opens', async () => {
    const openUrl = jest.fn(async () => {
      throw new Error('no handler');
    });
    await renderWithProviders(
      <BillPaymentCard bill={bill()} details={details} onReport={jest.fn()} openUrl={openUrl} />,
    );
    await fireEvent.press(screen.getByTestId('pay-upi'));
    expect(await screen.findByText(NO_UPI_APP)).toBeOnTheScreen();
  });

  it('hides Pay without payment details', async () => {
    await renderWithProviders(
      <BillPaymentCard bill={bill()} details={null} onReport={jest.fn()} />,
    );
    expect(screen.queryByTestId('pay-upi')).toBeNull();
    expect(screen.getByTestId('no-details')).toBeOnTheScreen();
  });

  it('hides Pay when the bill is paid', async () => {
    await renderWithProviders(
      <BillPaymentCard
        bill={bill({ status: 'paid', due_paise: 0, paid_by_cash: true })}
        details={details}
        onReport={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('pay-upi')).toBeNull();
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Paid (cash)');
  });

  it('shows the rejection reason and lets the owner pay again', async () => {
    await renderWithProviders(
      <BillPaymentCard
        bill={bill({ status: 'rejected', latest_reason: 'Not in bank statement' })}
        details={details}
        onReport={jest.fn()}
      />,
    );
    expect(screen.getByTestId('rejection-reason')).toHaveTextContent(
      'Rejected: Not in bank statement',
    );
    expect(screen.getByTestId('pay-upi')).toBeOnTheScreen();
  });
});

describe('BillPaymentCard: who pays (feature 017)', () => {
  const show = (over: Partial<BillPayment>) =>
    renderWithProviders(
      <BillPaymentCard bill={bill(over)} details={details} onReport={jest.fn()} />,
    );

  it('lets a paying tenant pay the whole bill', async () => {
    await show({ payer: 'tenant', party: 'tenant', payer_name: 'Ravi' });
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹3,100');
    expect(screen.getByTestId('pay-upi')).toBeOnTheScreen();
    expect(screen.queryByTestId('paid-by')).toBeNull();
  });

  it('shows the owner a tenant-paid bill read-only', async () => {
    await show({ payer: 'tenant', payer_name: 'Ravi', can_pay: false });
    expect(screen.getByTestId('paid-by')).toHaveTextContent('Paid by tenant: Ravi');
    expect(screen.queryByTestId('pay-upi')).toBeNull();
    expect(screen.queryByTestId('report-paid')).toBeNull();
  });

  it('shows the tenant an owner-paid bill read-only', async () => {
    await show({ payer: 'owner', party: 'tenant', can_pay: false });
    expect(screen.getByTestId('paid-by')).toHaveTextContent('Paid by owner');
    expect(screen.queryByTestId('pay-upi')).toBeNull();
  });

  it('asks a tenant for the water part of a split bill, without the whole bill', async () => {
    await show({
      payer: 'split',
      party: 'tenant',
      payer_name: null,
      total_paise: 210000,
      due_paise: 210000,
      bill_total_paise: null,
    });
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹2,100');
    expect(screen.getByText('Your part: water ₹2,100')).toBeOnTheScreen();
    expect(screen.queryByText(/3,100/)).toBeNull();
    expect(screen.getByTestId('pay-upi')).toBeOnTheScreen();
  });

  it('asks the owner for maintenance and also shows the whole bill', async () => {
    await show({ payer: 'split', payer_name: null, total_paise: 100000, due_paise: 100000 });
    expect(screen.getByText('Your part: maintenance ₹1,000 · Whole bill ₹3,100')).toBeOnTheScreen();
    expect(screen.getByTestId('report-paid')).toBeOnTheScreen();
  });
});

describe('payer rules for admins', () => {
  const part = (party: 'owner' | 'tenant', over = {}) => ({
    party,
    name: party === 'owner' ? 'Asha' : 'Ravi',
    amount_paise: party === 'owner' ? 100000 : 210000,
    due_paise: party === 'owner' ? 100000 : 210000,
    upi_amount: '0',
    status: 'unpaid' as const,
    ...over,
  });
  const row = (over: Partial<OverviewRow> = {}): OverviewRow => ({
    ...bill(),
    payer: 'split',
    parties: [part('owner'), part('tenant')],
    tenancy_active: true,
    ...over,
  });

  it('offers cash only for parts that are due and not waiting', () => {
    expect(cashParties(row()).map((p) => p.party)).toEqual(['owner', 'tenant']);
    expect(
      cashParties(
        row({ parties: [part('owner', { due_paise: 0 }), part('tenant', { status: 'waiting' })] }),
      ),
    ).toEqual([]);
  });

  it('allows a change of payer until there is a payment', () => {
    const paid = (status: 'waiting' | 'verified' | 'rejected') =>
      row({ payments: [{ status } as OverviewRow['payments'][number]] });
    expect(canChangePayer(row())).toBe(true);
    expect(canChangePayer(paid('rejected'))).toBe(true);
    expect(canChangePayer(paid('waiting'))).toBe(false);
    expect(canChangePayer(paid('verified'))).toBe(false);
    expect(canChangePayer(row({ payer: 'owner', tenancy_active: false }))).toBe(false);
  });

  it('changes the payer of one bill', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <ChangePayerDialog row={row()} onConfirm={onConfirm} onDismiss={jest.fn()} />,
    );
    expect(screen.getByTestId('confirm-payer')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('bill-payer-owner'));
    await fireEvent.press(screen.getByTestId('confirm-payer'));
    expect(onConfirm).toHaveBeenCalledWith('owner');
  });

  it('offers only the owner after the tenancy has ended', async () => {
    await renderWithProviders(
      <ChangePayerDialog
        row={row({ payer: 'tenant', tenancy_active: false })}
        onConfirm={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.getByTestId('bill-payer-owner')).toBeOnTheScreen();
    expect(screen.queryByTestId('bill-payer-tenant')).toBeNull();
  });

  it('asks who paid cash on a split bill and fills in their amount', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <CashDialog
        visible
        flatNumber="A-101"
        dueRupees="3100"
        today="2026-12-27"
        parties={[
          { party: 'owner', label: 'Asha (owner)', dueRupees: '1000' },
          { party: 'tenant', label: 'Ravi (tenant)', dueRupees: '2100' },
        ]}
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.press(screen.getByTestId('confirm-cash'));
    expect(
      await screen.findByText('Choose whether the owner or the tenant paid.'),
    ).toBeOnTheScreen();
    expect(onConfirm).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('cash-party-tenant'));
    await fireEvent.press(screen.getByTestId('confirm-cash'));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        { amount: '2100', paidOn: '2026-12-27', note: '' },
        'tenant',
      ),
    );
  });

  it('compares a split payment with the part, not the whole bill', async () => {
    await renderWithProviders(
      <WaitingPaymentItem
        item={{
          payment_id: 'p9',
          bill_id: 'bill1',
          flat_id: 'f1',
          flat_number: 'A-101',
          billing_month: '2026-11-01',
          bill_total_paise: 310000,
          amount_paise: 210000,
          upi_ref: '123456789012',
          paid_on: '2026-12-20',
          screenshot_path: null,
          submitted_at: '2026-12-20T10:00:00Z',
          party: 'tenant',
          payer_name: 'Ravi',
          party_amount_paise: 210000,
        }}
        onVerify={jest.fn()}
        onReject={jest.fn()}
      />,
    );
    expect(screen.getByText('Paid ₹2,100 of ₹2,100')).toBeOnTheScreen();
    expect(screen.getByText('From Ravi (tenant)')).toBeOnTheScreen();
    expect(screen.queryByText('Amount differs from the bill')).toBeNull();
  });
});

describe('ReportPaymentForm', () => {
  it('requires a 12-digit reference, then submits', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ReportPaymentForm
        today="2026-12-27"
        defaults={{ amount: '3100', paidOn: '2026-12-27', upiRef: '' }}
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.press(screen.getByTestId('submit-payment'));
    expect(
      await screen.findByText('Enter the 12-digit UPI transaction reference.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('UPI transaction reference'), '123456789012');
    await fireEvent.press(screen.getByTestId('submit-payment'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]).toEqual([
      { amount: '3100', paidOn: '2026-12-27', upiRef: '123456789012' },
      null,
    ]);
  });
});

describe('ReportPaymentForm date', () => {
  it('picks the payment date from a calendar; future days cannot be chosen', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ReportPaymentForm
        today="2026-12-27"
        defaults={{ amount: '3100', paidOn: '2026-12-27', upiRef: '123456789012' }}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByLabelText('Date paid').props.value).toBe('27 Dec 2026');
    await pickDate('Date paid', '2026-12-28');
    expect(screen.getByLabelText('Date paid').props.value).toBe('27 Dec 2026');
    await pickDate('Date paid', '2026-11-30');
    expect(screen.getByLabelText('Date paid').props.value).toBe('30 Nov 2026');
    await fireEvent.press(screen.getByTestId('submit-payment'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].paidOn).toBe('2026-11-30');
  });
});

describe('PaymentDetailsCard', () => {
  it('shows copy buttons for the UPI ID, payment mobile number and account number', async () => {
    await renderWithProviders(<PaymentDetailsCard details={details} />);
    expect(screen.getByLabelText('Copy UPI ID')).toBeOnTheScreen();
    expect(screen.getByLabelText('Copy Payment mobile number')).toBeOnTheScreen();
    expect(screen.getByLabelText('Copy Account number')).toBeOnTheScreen();
    expect(screen.getByTestId('details-mobile-value')).toHaveTextContent('9876543210');
  });

  it('hides the mobile row when no number is set', async () => {
    await renderWithProviders(
      <PaymentDetailsCard details={{ ...details, payment_mobile: null }} />,
    );
    expect(screen.queryByLabelText('Copy Payment mobile number')).toBeNull();
    expect(screen.getByLabelText('Copy UPI ID')).toBeOnTheScreen();
    expect(screen.getByLabelText('Copy Account number')).toBeOnTheScreen();
  });
});

describe('PaymentDetailsForm', () => {
  const empty = {
    accountName: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    paymentMobile: '',
  };

  it('shows field errors and submits normalised values', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<PaymentDetailsForm defaults={empty} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByTestId('save-details'));
    expect(await screen.findByText('Enter the account name.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Account name'), 'Block A Association');
    await fireEvent.changeText(screen.getByLabelText('Bank name'), 'SBI');
    await fireEvent.changeText(screen.getByLabelText('Account number'), '00123456789');
    await fireEvent.changeText(screen.getByLabelText('IFSC'), 'sbin0001234');
    await fireEvent.changeText(screen.getByLabelText('UPI ID'), 'BlockA@SBI');
    await fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      values: {
        accountName: 'Block A Association',
        bankName: 'SBI',
        accountNumber: '00123456789',
        ifsc: 'SBIN0001234',
        upiId: 'blocka@sbi',
        paymentMobile: '',
      },
      qr: null,
      keptQrPath: null,
    });
  });

  it('validates the optional payment mobile number (10 digits, starting 6-9)', async () => {
    const onSubmit = jest.fn();
    const filled = {
      accountName: 'A',
      bankName: 'SBI',
      accountNumber: '123456789',
      ifsc: 'SBIN0001234',
      upiId: 'ab@sbi',
      paymentMobile: '',
    };
    await renderWithProviders(<PaymentDetailsForm defaults={filled} onSubmit={onSubmit} />);
    const field = screen.getByLabelText('Payment mobile number (optional)');

    await fireEvent.changeText(field, '1234567890');
    await fireEvent.press(screen.getByTestId('save-details'));
    expect(
      await screen.findByText('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.'),
    ).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();

    await fireEvent.changeText(field, '9876543210');
    await fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].values.paymentMobile).toBe('9876543210');

    await fireEvent.changeText(field, '');
    await fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0].values.paymentMobile).toBe('');
  });

  it('keeps the stored QR unless removed', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <PaymentDetailsForm
        defaults={{
          accountName: 'A',
          bankName: 'SBI',
          accountNumber: '123456789',
          ifsc: 'SBIN0001234',
          upiId: 'ab@sbi',
          paymentMobile: '',
        }}
        existingQr={{ path: 'x/b1/qr-1.png', url: 'https://example.test/qr.png' }}
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].keptQrPath).toBe('x/b1/qr-1.png');
    await fireEvent.press(screen.getByTestId('qr-remove'));
    await fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0].keptQrPath).toBeNull();
  });
});

describe('admin review', () => {
  const item: WaitingPayment = {
    payment_id: 'p1',
    bill_id: 'bill1',
    flat_id: 'f1',
    flat_number: 'A-101',
    billing_month: '2026-11-01',
    bill_total_paise: 310000,
    amount_paise: 200000,
    upi_ref: '123456789012',
    paid_on: '2026-12-20',
    screenshot_path: null,
    submitted_at: '2026-12-20T10:00:00Z',
    party: 'owner',
    payer_name: 'Asha',
    party_amount_paise: 310000,
  };

  it('shows the report and flags an amount that differs from the bill', async () => {
    const onVerify = jest.fn();
    const onReject = jest.fn();
    await renderWithProviders(
      <WaitingPaymentItem item={item} onVerify={onVerify} onReject={onReject} />,
    );
    expect(screen.getByText('Paid ₹2,000 of ₹3,100')).toBeOnTheScreen();
    expect(screen.getByText('Amount differs from the bill')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('verify-p1'));
    await fireEvent.press(screen.getByTestId('reject-p1'));
    expect(onVerify).toHaveBeenCalled();
    expect(onReject).toHaveBeenCalled();
  });

  it('rejecting needs a reason', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <ReasonDialog
        visible
        title="Reject payment"
        confirmLabel="Reject"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.press(screen.getByTestId('confirm-reason'));
    expect(
      await screen.findByText('Give a reason so the owner knows what to fix.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Reason'), 'Not in bank statement');
    await fireEvent.press(screen.getByTestId('confirm-reason'));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({ reason: 'Not in bank statement' }),
    );
  });

  it('records cash with the due amount pre-filled', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <CashDialog
        visible
        flatNumber="A-101"
        dueRupees="1100"
        today="2026-12-27"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.press(screen.getByTestId('confirm-cash'));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({ amount: '1100', paidOn: '2026-12-27', note: '' }),
    );
  });
});

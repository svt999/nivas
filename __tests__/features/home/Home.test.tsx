import { fireEvent, screen } from '@testing-library/react-native';

import { AdminHome } from '@/features/home/AdminHome';
import { OwnerHome } from '@/features/home/OwnerHome';

import { renderWithProviders } from '../../testUtils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const mockOwnerName = jest.fn();
const mockLatestBill = jest.fn();
jest.mock('@/features/home/api', () => ({
  useOwnerName: () => mockOwnerName(),
  useLatestOwnBill: () => mockLatestBill(),
}));

const mockTopBar = jest.fn();
jest.mock('@/components/TopBarContext', () => ({ useTopBar: (v: unknown) => mockTopBar(v) }));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ email: 'sai.admin@example.com' }),
}));

const mockSummary = jest.fn();
const mockSheet = jest.fn();
jest.mock('@/features/tankers/api', () => ({ useMonthSummary: () => mockSummary() }));
jest.mock('@/features/billing/api', () => ({ useBillingSheet: () => mockSheet() }));
const mockReminders = jest.fn();
jest.mock('@/features/amc/api', () => ({ useAmcReminders: () => mockReminders() }));
const mockNotice = jest.fn();
const mockAck = jest.fn();
const mockPayBills = jest.fn();
jest.mock('@/features/payments/api', () => ({
  useMyBillPayments: () => mockPayBills(),
  usePaymentDetails: () => ({ data: { upi_id: 'assoc@sbi', account_name: 'Assoc' } }),
  usePaymentDetailsNotice: () => mockNotice(),
  useAckPaymentDetails: () => ({ mutate: mockAck, isPending: false }),
}));

beforeEach(() => {
  mockPush.mockClear();
  mockAck.mockClear();
  mockNotice.mockReturnValue({ data: null });
  mockPayBills.mockReturnValue({ data: [] });
  mockReminders.mockReturnValue({ data: [] });
  mockOwnerName.mockReturnValue({ data: 'Sai Kumar' });
  mockLatestBill.mockReturnValue({
    isPending: false,
    data: {
      billing_month: '2027-03-01',
      litres_used: 15000,
      water_charge_paise: 199600,
      fixed_maintenance_paise: 100000,
      total_paise: 299600,
    },
  });
  mockSummary.mockReturnValue({
    data: {
      total_tankers: 23,
      total_cost_paise: 3060000,
      total_litres: 230000,
      avg_rate_paise: 133043,
      cost_per_kl_paise: 13304,
    },
  });
  mockSheet.mockReturnValue({
    data: [
      { flat_id: 'a', current_reading: 100, bill_status: 'current' },
      { flat_id: 'b', current_reading: 200, bill_status: 'out_of_date' },
      { flat_id: 'c', current_reading: null, bill_status: 'none' },
    ],
  });
});

const payBill = (over: Record<string, unknown> = {}) => ({
  bill_id: 'bill1',
  flat_id: 'f1',
  flat_number: 'A-101',
  billing_month: '2027-03-01',
  total_paise: 299600,
  verified_paise: 0,
  due_paise: 299600,
  upi_amount: '2996.00',
  status: 'unpaid',
  latest_reason: null,
  paid_by_cash: false,
  payments: [],
  bill_total_paise: 299600,
  payer: 'owner',
  party: 'owner',
  can_pay: true,
  payer_name: 'Sai Kumar',
  ...over,
});

describe('OwnerHome bill and pay', () => {
  it('shows amount due, Unpaid and Pay via UPI for an unpaid bill', async () => {
    mockPayBills.mockReturnValue({ data: [payBill()] });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByTestId('bill-A-101')).toBeOnTheScreen();
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Unpaid');
    expect(screen.getByTestId('pay-upi')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('report-paid'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/pay/report?billId=bill1');
  });

  it('shows waiting without a Pay button', async () => {
    mockPayBills.mockReturnValue({ data: [payBill({ status: 'waiting' })] });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Waiting for verification');
    expect(screen.queryByTestId('pay-upi')).toBeNull();
  });

  it('shows partly paid with the remaining due', async () => {
    mockPayBills.mockReturnValue({
      data: [payBill({ status: 'partly_paid', verified_paise: 100000, due_paise: 199600 })],
    });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Partly paid · ₹1,996 due');
    expect(screen.getByTestId('pay-upi')).toBeOnTheScreen();
  });

  it('shows Paid and no Pay button once fully paid', async () => {
    mockPayBills.mockReturnValue({
      data: [payBill({ status: 'paid', verified_paise: 299600, due_paise: 0 })],
    });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByTestId('bill-status')).toHaveTextContent('Paid');
    expect(screen.queryByTestId('pay-upi')).toBeNull();
  });

  it('shows no bill yet when nothing has been generated', async () => {
    mockLatestBill.mockReturnValue({ isPending: false, data: null });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByText('No bill has been generated yet.')).toBeOnTheScreen();
  });
});

describe('OwnerHome for a tenant (feature 017)', () => {
  it('greets the tenant, not the owner, and shows their part only', async () => {
    mockPayBills.mockReturnValue({
      data: [
        payBill({
          payer: 'split',
          party: 'tenant',
          total_paise: 199600,
          due_paise: 199600,
          bill_total_paise: null,
        }),
      ],
    });
    mockLatestBill.mockReturnValue({
      isPending: false,
      data: {
        billing_month: '2027-03-01',
        litres_used: 15000,
        water_charge_paise: 199600,
        fixed_maintenance_paise: null,
        total_paise: 199600,
      },
    });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" isTenant />);
    expect(mockTopBar.mock.lastCall?.[0].greeting).not.toMatch(/Kumar|, Sai Kumar/);
    expect(mockTopBar.mock.lastCall?.[0].greeting).toMatch(/, Sai$/);
    expect(screen.getByText('Your part: water ₹1,996')).toBeOnTheScreen();
    expect(screen.queryByText('Maintenance')).toBeNull();
    expect(screen.queryByText(/2,996/)).toBeNull();
    for (const label of ['Pay', 'Bills', 'Water', 'Expenses']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });
});

describe('OwnerHome', () => {
  it('shows the latest bill in the blue card with Indian formatting, four tiles and the bill lines', async () => {
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByText('March 2027 bill')).toBeOnTheScreen();
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹2,996');
    expect(screen.getByText('15,000 L of water used')).toBeOnTheScreen();
    for (const label of ['Pay', 'Bills', 'Water', 'Expenses']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.getByText('Water · 15 KL')).toBeOnTheScreen();
    expect(screen.getByText('₹1,996')).toBeOnTheScreen();
    expect(screen.getByText('Maintenance')).toBeOnTheScreen();
    expect(screen.getByText('₹1,000')).toBeOnTheScreen();
  });

  it('opens the bills and the coming soon screens from the tiles', async () => {
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    await fireEvent.press(screen.getByTestId('tile-bills'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/billing/bills');
    await fireEvent.press(screen.getByTestId('tile-pay'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/pay');
    await fireEvent.press(screen.getByTestId('tile-expenses'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/expenses');
  });

  it('shows the payment details notice and dismisses it', async () => {
    mockNotice.mockReturnValue({ data: '2026-12-20T10:00:00Z' });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByTestId('details-changed-notice')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('details-changed-ok'));
    expect(mockAck).toHaveBeenCalled();
  });

  it('says no bill has been generated yet when there is none', async () => {
    mockLatestBill.mockReturnValue({ isPending: false, data: null });
    await renderWithProviders(<OwnerHome blockId="b1" flatId="f1" />);
    expect(screen.getByText('No bill has been generated yet.')).toBeOnTheScreen();
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('–');
  });
});

describe('AdminHome', () => {
  it('shows the tanker total, four tiles and the readings and bills cards', async () => {
    await renderWithProviders(<AdminHome blockId="b1" />);
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹30,600');
    expect(screen.getByText('23 tankers · 230 KL')).toBeOnTheScreen();
    for (const label of ['Readings', 'Tankers', 'Expense', 'Verify']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('home-readings')).toHaveTextContent(/2 of 3/);
    expect(screen.getByText('1 out of date')).toBeOnTheScreen();
  });

  it('opens readings and tankers and the coming soon screens', async () => {
    await renderWithProviders(<AdminHome blockId="b1" />);
    await fireEvent.press(screen.getByTestId('tile-readings'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/billing');
    await fireEvent.press(screen.getByTestId('tile-tankers'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/tankers');
    await fireEvent.press(screen.getByTestId('tile-expense'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/expenses');
    await fireEvent.press(screen.getByTestId('tile-verify'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/payments');
  });

  it('opens the month dashboard for the billing month', async () => {
    await renderWithProviders(<AdminHome blockId="b1" />);
    await fireEvent.press(screen.getByTestId('home-dashboard'));
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/blocks\/b1\/dashboard\?month=\d{4}-\d{2}-01$/),
    );
  });

  it('shows no renewal card when nothing is due', async () => {
    await renderWithProviders(<AdminHome blockId="b1" />);
    expect(screen.queryByText('Contract renewals due')).toBeNull();
  });

  it('shows an AMC renewal reminder and opens the contract', async () => {
    mockReminders.mockReturnValue({
      data: [
        {
          amc_id: 'm1',
          amc_type: 'generator',
          vendor: 'Gen Co',
          end_date: '2027-01-20',
          days_left: 24,
        },
      ],
    });
    await renderWithProviders(<AdminHome blockId="b1" />);
    expect(
      screen.getByText('Generator AMC with Gen Co ends on 20 Jan 2027 – 24 days left'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('reminder-m1'));
    expect(mockPush).toHaveBeenLastCalledWith('/blocks/b1/amc/m1');
  });

  it('shows Up to date when every bill is current', async () => {
    mockSheet.mockReturnValue({
      data: [{ flat_id: 'a', current_reading: 100, bill_status: 'current' }],
    });
    await renderWithProviders(<AdminHome blockId="b1" />);
    expect(screen.getByText('Up to date')).toBeOnTheScreen();
  });

  it('shows Not generated when there are no bills yet', async () => {
    mockSheet.mockReturnValue({
      data: [{ flat_id: 'a', current_reading: null, bill_status: 'none' }],
    });
    await renderWithProviders(<AdminHome blockId="b1" />);
    expect(screen.getByText('Not generated')).toBeOnTheScreen();
  });
});

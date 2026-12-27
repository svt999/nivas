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

jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ email: 'sai.admin@example.com' }),
}));

const mockSummary = jest.fn();
const mockSheet = jest.fn();
jest.mock('@/features/tankers/api', () => ({ useMonthSummary: () => mockSummary() }));
jest.mock('@/features/billing/api', () => ({ useBillingSheet: () => mockSheet() }));

beforeEach(() => {
  mockPush.mockClear();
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
    expect(mockPush).toHaveBeenLastCalledWith('/coming-soon?title=Pay');
    await fireEvent.press(screen.getByTestId('tile-expenses'));
    expect(mockPush).toHaveBeenLastCalledWith('/coming-soon?title=Expenses');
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
    await fireEvent.press(screen.getByTestId('tile-verify'));
    expect(mockPush).toHaveBeenLastCalledWith('/coming-soon?title=Verify%20payments');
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

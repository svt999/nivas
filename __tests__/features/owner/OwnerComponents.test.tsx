import { fireEvent, screen, within } from '@testing-library/react-native';

import type { AmcRow } from '@/features/amc/api';
import { NoticeList } from '@/features/notices/components/NoticeList';
import type { SpendingItem } from '@/features/expenses/api';
import type { OwnerAccounts, OwnerBillRow, PaymentHistoryRow } from '@/features/owner/api';
import {
  BlockAccounts,
  balanceText,
  monthStateText,
} from '@/features/owner/components/BlockAccounts';
import { OwnerBillsList, usageText } from '@/features/owner/components/OwnerBillsList';
import { PaymentHistoryList, methodText } from '@/features/owner/components/PaymentHistoryList';
import { TankerEntriesCard } from '@/features/owner/components/TankerEntriesCard';

import { renderWithProviders } from '../../testUtils';

const row = (over: Partial<OwnerBillRow> = {}): OwnerBillRow => ({
  flat_number: 'A-102',
  is_mine: false,
  own_flat_id: null,
  litres_used: 15000,
  water_charge_paise: 210000,
  fixed_maintenance_paise: 100000,
  total_paise: 310000,
  ...over,
});

const accounts = (over: Partial<OwnerAccounts> = {}): OwnerAccounts => ({
  month: '2026-11-01',
  billed_paise: 4800000,
  collected_paise: 4000000,
  spent_by_category: [
    { category: 'tankers', total_paise: 3060000 },
    { category: 'mops', total_paise: 50000 },
    { category: 'phenyl', total_paise: 0 },
  ],
  spent_paise: 3110000,
  tanker_count: 23,
  avg_rate_paise: 133043,
  cost_per_kl_paise: 13304,
  delivered_litres: 230000,
  used_litres: 212500,
  water_difference_litres: 17500,
  water_difference_pct: 7.6,
  adjustments_paise: 0,
  balance_started: true,
  opening_paise: 1000000,
  closing_paise: 1890000,
  is_closed: false,
  closed_at: null,
  ...over,
});

describe('OwnerBillsList', () => {
  it('formats usage in litres and KL', () => {
    expect(usageText(15000)).toBe('15,000 L · 15 KL');
  });

  it('shows every flat, own flat first and marked, with no other details', async () => {
    const onStatement = jest.fn();
    await renderWithProviders(
      <OwnerBillsList
        rows={[row({ flat_number: 'A-101', is_mine: true, own_flat_id: 'f1' }), row()]}
        onStatement={onStatement}
      />,
    );
    expect(screen.getByText('Your flat · A-101')).toBeOnTheScreen();
    expect(screen.getByText('All flats (2)')).toBeOnTheScreen();
    expect(screen.getByTestId('flat-A-102')).toHaveTextContent(/15,000 L · 15 KL/);
    expect(screen.getByTestId('flat-A-102')).toHaveTextContent(/₹3,100/);
    expect(screen.getByText('You')).toBeOnTheScreen();
    expect(screen.queryByTestId('statement-A-102')).toBeNull();
    await fireEvent.press(screen.getByTestId('statement-A-101'));
    expect(onStatement).toHaveBeenCalledWith('f1', 'A-101');
  });

  it("shows a tenant's part of a split bill, never the whole bill, on their own card", async () => {
    await renderWithProviders(
      <OwnerBillsList
        rows={[row({ flat_number: 'A-101', is_mine: true, own_flat_id: 'f1' }), row()]}
        ownBills={[
          {
            flat_id: 'f1',
            flat_number: 'A-101',
            previous_reading: 0,
            current_reading: 15000,
            litres_used: 15000,
            fixed_maintenance_paise: null,
            water_charge_paise: 210000,
            total_paise: 210000,
          },
        ]}
      />,
    );
    const own = within(screen.getByTestId('own-A-101'));
    expect(own.getByText('Your part: water')).toBeOnTheScreen();
    expect(own.queryByText('Maintenance')).toBeNull();
    expect(own.queryByText('₹3,100')).toBeNull();
  });

  it("has no card for an earlier resident's bill", async () => {
    await renderWithProviders(
      <OwnerBillsList rows={[row({ flat_number: 'A-101', is_mine: true })]} ownBills={[]} />,
    );
    expect(screen.queryByTestId('own-A-101')).toBeNull();
  });

  it('shows an empty message when there are no bills', async () => {
    await renderWithProviders(<OwnerBillsList rows={[]} />);
    expect(screen.getByText('No bills have been generated for this month yet.')).toBeOnTheScreen();
  });
});

describe('BlockAccounts', () => {
  const contract: AmcRow = {
    id: 'c1',
    block_id: 'b1',
    amc_type: 'lift',
    vendor: 'Lift Co',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    amount_paise: 2000000,
    note: null,
    paid_on: '2026-01-05',
    status: 'ending_soon',
    days_left: 4,
    is_superseded: false,
  };
  const expense: SpendingItem = {
    item_id: 'e1',
    source: 'expense',
    category: 'mops',
    item_date: '2026-11-10',
    amount_paise: 50000,
    note: 'Two mops',
    vendor: null,
    receipt_path: 'x/y/z.jpg',
  };

  it('labels balance and month state', () => {
    expect(balanceText({ balance_started: false, closing_paise: null })).toBe('Not available yet');
    expect(balanceText({ balance_started: true, closing_paise: 1890000 })).toBe('₹18,900');
    expect(monthStateText({ is_closed: false, month: '2026-11-01' })).toBe(
      'November 2026 is still open – figures may change',
    );
    expect(monthStateText({ is_closed: true, month: '2026-11-01' })).toBe(
      'November 2026 is closed',
    );
  });

  it('shows balance, money, non-zero categories, expenses and AMC status', async () => {
    const onReceipt = jest.fn();
    await renderWithProviders(
      <BlockAccounts
        accounts={accounts()}
        expenses={[expense]}
        contracts={[contract, { ...contract, id: 'old', is_superseded: true, vendor: 'Old Co' }]}
        onReceipt={onReceipt}
      />,
    );
    expect(screen.getByTestId('owner-balance')).toHaveTextContent('₹18,900');
    expect(screen.getByText('Collected')).toBeOnTheScreen();
    expect(screen.getByText('Water tankers')).toBeOnTheScreen();
    expect(screen.queryByText('Phenyl')).toBeNull();
    expect(screen.getByText('Two mops')).toBeOnTheScreen();
    expect(screen.getByText('Lift Co')).toBeOnTheScreen();
    expect(screen.queryByText('Old Co')).toBeNull();
    expect(screen.getByTestId('owner-amc')).toHaveTextContent(/Ending soon · 4 days left/);
    await fireEvent.press(screen.getByTestId('spending-e1'));
    expect(onReceipt).toHaveBeenCalledWith(expense);
  });

  it('shows Not available yet before a starting balance', async () => {
    await renderWithProviders(
      <BlockAccounts
        accounts={accounts({ balance_started: false, opening_paise: null, closing_paise: null })}
        expenses={[]}
        contracts={[]}
      />,
    );
    expect(screen.getByTestId('owner-balance')).toHaveTextContent('Not available yet');
    expect(screen.getByText('No expenses this month.')).toBeOnTheScreen();
    expect(screen.getByText('No contracts recorded.')).toBeOnTheScreen();
  });
});

describe('TankerEntriesCard', () => {
  it('shows figures and deliveries by date', async () => {
    await renderWithProviders(
      <TankerEntriesCard
        accounts={accounts()}
        deliveries={[
          {
            id: 'd1',
            block_id: 'b1',
            delivery_date: '2026-11-05',
            tanker_count: 3,
            rate_paise: 140000,
            capacity_litres: 10000,
            vendor: 'Vendor',
            note: null,
          },
        ]}
      />,
    );
    expect(screen.getByTestId('owner-tankers')).toHaveTextContent(/23/);
    expect(screen.getByTestId('owner-tankers')).toHaveTextContent(/₹1,330.43/);
    expect(screen.getByTestId('owner-tankers')).toHaveTextContent(/2026-11-05\s+·\s+3 × ₹1,400/);
  });
});

describe('PaymentHistoryList', () => {
  const p = (over: Partial<PaymentHistoryRow> = {}): PaymentHistoryRow => ({
    id: 'p1',
    flat_number: 'A-101',
    billing_month: '2026-11-01',
    paid_on: '2026-11-22',
    method: 'upi',
    amount_paise: 310000,
    upi_ref: '222222222222',
    status: 'verified',
    reason: null,
    party: 'owner',
    payer_name: 'Asha',
    ...over,
  });

  it('describes the method', () => {
    expect(methodText({ method: 'cash', upi_ref: null })).toBe('Cash');
    expect(methodText({ method: 'upi', upi_ref: '123' })).toBe('UPI · 123');
  });

  it('lists payments with status and rejection reason', async () => {
    await renderWithProviders(
      <PaymentHistoryList
        rows={[
          p(),
          p({ id: 'p2', status: 'rejected', reason: 'Not in bank statement', upi_ref: '1' }),
          p({ id: 'p3', method: 'cash', upi_ref: null }),
        ]}
      />,
    );
    expect(screen.getByTestId('history-p1')).toHaveTextContent(/A-101 · November 2026 bill/);
    expect(screen.getByTestId('history-p1')).toHaveTextContent(/Verified/);
    expect(screen.getByText('Reason: Not in bank statement')).toBeOnTheScreen();
    expect(screen.getByTestId('history-p3')).toHaveTextContent(/Cash/);
  });

  it('says who paid once a tenant has paid too', async () => {
    await renderWithProviders(
      <PaymentHistoryList
        rows={[p({ id: 'p1', party: 'tenant', payer_name: 'Ravi' }), p({ id: 'p2' })]}
      />,
    );
    expect(screen.getByTestId('history-p1')).toHaveTextContent(/Ravi \(tenant\)/);
    expect(screen.getByTestId('history-p2')).toHaveTextContent(/Asha \(owner\)/);
  });

  it('shows an empty message', async () => {
    await renderWithProviders(<PaymentHistoryList rows={[]} />);
    expect(screen.getByText("You haven't made any payments yet.")).toBeOnTheScreen();
  });
});

describe('bill notice for a rented flat', () => {
  it('shows the month, the amount and who pays, and can be dismissed', async () => {
    const onDismiss = jest.fn();
    await renderWithProviders(
      <NoticeList
        notices={[
          {
            id: 'n1',
            apartment_id: 'x',
            block_id: 'b1',
            kind: 'bill_ready',
            title: 'Bill ready for A-101',
            body: 'The bill for Nov 2026 is ready: ₹3,100. Your tenant pays it.',
            created_at: '2026-12-01T05:00:00Z',
          },
        ]}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText('Bill ready for A-101')).toBeOnTheScreen();
    expect(screen.getByText(/Your tenant pays it/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('notice-dismiss-n1'));
    expect(onDismiss).toHaveBeenCalledWith('n1');
  });
});

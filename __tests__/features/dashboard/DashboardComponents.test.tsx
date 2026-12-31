import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { ClosePreview, MonthSummary } from '@/features/dashboard/api';
import { AdjustmentDialog } from '@/features/dashboard/components/AdjustmentDialog';
import { CloseMonthDialog } from '@/features/dashboard/components/CloseMonthDialog';
import { MonthDashboard } from '@/features/dashboard/components/MonthDashboard';
import { StartingBalanceForm } from '@/features/dashboard/components/StartingBalanceForm';

import { renderWithProviders } from '../../testUtils';

const summary = (over: Partial<MonthSummary> = {}): MonthSummary => ({
  month: '2026-11-01',
  billed_paise: 4800000,
  collected_paise: 4000000,
  pending_paise: 800000,
  unpaid_flats: [{ flat_id: 'f1', flat_number: 'A-101', due_paise: 800000, status: 'unpaid' }],
  spent_by_category: [
    { category: 'tankers', total_paise: 3060000 },
    { category: 'mops', total_paise: 1500000 },
    { category: 'phenyl', total_paise: 0 },
  ],
  spent_paise: 4560000,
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
  closing_paise: 440000,
  is_closed: false,
  closed_at: null,
  closed_by_email: null,
  ...over,
});

describe('MonthDashboard', () => {
  it('shows every figure with Indian formatting', async () => {
    await renderWithProviders(<MonthDashboard summary={summary()} />);
    expect(screen.getByTestId('closing-balance')).toHaveTextContent('₹4,400');
    expect(screen.getByTestId('billed')).toHaveTextContent('₹48,000');
    expect(screen.getByTestId('pending')).toHaveTextContent('₹8,000');
    expect(screen.getByTestId('avg-rate')).toHaveTextContent('₹1,330.43');
    expect(screen.getByTestId('cost-per-kl')).toHaveTextContent('₹133.04');
    expect(screen.getByTestId('unpaid-A-101')).toBeOnTheScreen();
    expect(screen.getByTestId('spent-tankers')).toBeOnTheScreen();
    expect(screen.queryByTestId('spent-phenyl')).toBeNull();
    expect(screen.getByTestId('water-difference')).toHaveTextContent(
      /17\.5 KL not accounted for \(7\.6%\)/,
    );
    expect(screen.getByTestId('month-status')).toHaveTextContent('Open');
  });

  it('shows dashes with no tankers, Not set before the balance starts, and the closed note', async () => {
    await renderWithProviders(
      <MonthDashboard
        summary={summary({
          tanker_count: 0,
          avg_rate_paise: null,
          cost_per_kl_paise: null,
          balance_started: false,
          opening_paise: null,
          closing_paise: null,
          is_closed: true,
          closed_at: '2026-12-02T10:00:00Z',
          closed_by_email: 'Asha Rao',
        })}
      />,
    );
    expect(screen.getByTestId('avg-rate')).toHaveTextContent('–');
    expect(screen.getByTestId('closing-balance')).toHaveTextContent('Not set');
    expect(screen.getByTestId('month-status')).toHaveTextContent(
      'Closed on 2026-12-02 by Asha Rao',
    );
  });
});

describe('CloseMonthDialog', () => {
  const preview = (over: Partial<ClosePreview> = {}): ClosePreview => ({
    can_close: true,
    blocker: null,
    waiting_payments: 1,
    out_of_date_bills: 0,
    flats_without_reading: 0,
    summary: summary(),
    ...over,
  });

  it('warns but allows closing', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <CloseMonthDialog
        visible
        month="2026-11-01"
        preview={preview()}
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByText('1 payment(s) are still waiting for verification.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('confirm-close'));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('explains a blocker and does not close', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <CloseMonthDialog
        visible
        month="2026-11-01"
        preview={preview({ can_close: false, blocker: 'PREVIOUS_OPEN' })}
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByTestId('close-blocker')).toHaveTextContent(
      'Close the previous month first.',
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('confirm-close'));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('AdjustmentDialog', () => {
  it('refuses ₹0 and accepts a negative amount with a reason', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <AdjustmentDialog
        visible
        entryMonth="2026-12-01"
        defaults={{ amount: '0', reason: '', correctsMonth: '' }}
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.press(screen.getByTestId('confirm-adjustment'));
    expect(await screen.findByText('The amount cannot be ₹0.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Amount'), '-500');
    await fireEvent.changeText(screen.getByLabelText('Reason'), 'Electricity entered twice');
    await fireEvent.changeText(screen.getByLabelText('Corrects month (optional)'), '2026-11');
    await fireEvent.press(screen.getByTestId('confirm-adjustment'));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        amount: '-500',
        reason: 'Electricity entered twice',
        correctsMonth: '2026-11',
      }),
    );
  });
});

describe('StartingBalanceForm', () => {
  it('submits the month and a signed amount', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <StartingBalanceForm defaults={{ startMonth: '2026-10', amount: '' }} onSubmit={onSubmit} />,
    );
    await fireEvent.changeText(screen.getByLabelText('Balance at the start'), '10000');
    await fireEvent.press(screen.getByTestId('save-starting-balance'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ startMonth: '2026-10', amount: '10000' }),
    );
  });

  it('shows the fixed application start month and submits the carry-forward balance', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <StartingBalanceForm
        defaults={{ startMonth: '2026-11', amount: '' }}
        fixedStartMonth="2026-11"
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByTestId('fixed-start-month')).toHaveTextContent(
      'First tracked month: 2026-11',
    );
    expect(screen.queryByLabelText('First month')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Balance at the start'), '-7502');
    await fireEvent.press(screen.getByTestId('save-starting-balance'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ startMonth: '2026-11', amount: '-7502' }),
    );
  });
});

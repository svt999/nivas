import { fireEvent, screen } from '@testing-library/react-native';

import type { AmcReminder } from '@/features/amc/api';
import { AmcCard, statusLabel } from '@/features/amc/components/AmcCard';
import { AmcReminderCard, reminderText } from '@/features/amc/components/AmcReminderCard';

import { renderWithProviders } from '../../testUtils';

const reminder: AmcReminder = {
  amc_id: 'm1',
  amc_type: 'generator',
  vendor: 'Gen Co',
  end_date: '2027-01-20',
  days_left: 24,
};

describe('AmcReminderCard', () => {
  it('words the reminder with type, vendor, end date and days left', () => {
    expect(reminderText(reminder)).toBe(
      'Generator AMC with Gen Co ends on 20 Jan 2027 – 24 days left',
    );
    expect(reminderText({ ...reminder, amc_type: 'lift', days_left: 1 })).toBe(
      'Lift AMC with Gen Co ends on 20 Jan 2027 – 1 day left',
    );
    expect(reminderText({ ...reminder, days_left: 0 })).toBe(
      'Generator AMC with Gen Co ends on 20 Jan 2027 – ends today',
    );
  });

  it('renders nothing without reminders', async () => {
    await renderWithProviders(<AmcReminderCard reminders={[]} onOpen={jest.fn()} />);
    expect(screen.queryByText('Contract renewals due')).toBeNull();
  });

  it('opens the contract when tapped', async () => {
    const onOpen = jest.fn();
    await renderWithProviders(<AmcReminderCard reminders={[reminder]} onOpen={onOpen} />);
    await fireEvent.press(screen.getByTestId('reminder-m1'));
    expect(onOpen).toHaveBeenCalledWith(reminder);
  });
});

describe('AmcCard', () => {
  const row = {
    id: 'm1',
    block_id: 'b1',
    amc_type: 'lift' as const,
    vendor: 'ABC Elevators',
    start_date: '2027-01-01',
    end_date: '2027-12-31',
    amount_paise: 3600000,
    note: null,
    paid_on: null,
    status: 'active' as const,
    days_left: 300,
    is_superseded: false,
  };

  it('shows status and paid state as text', async () => {
    await renderWithProviders(<AmcCard row={row} />);
    expect(screen.getByText('Active')).toBeOnTheScreen();
    expect(screen.getByText('Unpaid')).toBeOnTheScreen();
    expect(screen.getByText('₹36,000')).toBeOnTheScreen();
    expect(screen.getByText('1 Jan 2027 – 31 Dec 2027')).toBeOnTheScreen();
  });

  it('shows the payment date and ending-soon days', async () => {
    await renderWithProviders(
      <AmcCard row={{ ...row, paid_on: '2026-12-20', status: 'ending_soon', days_left: 24 }} />,
    );
    expect(screen.getByText('Paid on 20 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByText('Ending soon · 24 days left')).toBeOnTheScreen();
    expect(statusLabel({ status: 'ended', days_left: -3 })).toBe('Ended');
  });
});

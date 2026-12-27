import { fireEvent, screen } from '@testing-library/react-native';

import { MonthContent } from '@/features/tankers/components/MonthContent';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';

import { renderWithProviders } from '../../testUtils';

const example = {
  total_tankers: 23,
  total_cost_paise: 3060000,
  total_litres: 230000,
  avg_rate_paise: 133043,
  cost_per_kl_paise: 13304,
};

const rows = [
  {
    id: 'a',
    block_id: 'b',
    delivery_date: '2027-03-02',
    tanker_count: 15,
    rate_paise: 140000,
    capacity_litres: 10000,
    vendor: 'Vendor 1',
    note: null,
  },
  {
    id: 'b',
    block_id: 'b',
    delivery_date: '2027-03-09',
    tanker_count: 8,
    rate_paise: 120000,
    capacity_litres: 10000,
    vendor: 'Vendor 2',
    note: 'cheaper',
  },
];

describe('MonthContent', () => {
  it('shows the worked example summary', async () => {
    await renderWithProviders(<MonthContent summary={example} deliveries={rows} />);
    expect(screen.getByTestId('sum-tankers')).toHaveTextContent('23');
    expect(screen.getByTestId('sum-cost')).toHaveTextContent('₹30,600');
    expect(screen.getByTestId('sum-kl')).toHaveTextContent('230 KL');
    expect(screen.getByTestId('sum-average')).toHaveTextContent('₹1,330.43');
    expect(screen.getByTestId('sum-per-kl')).toHaveTextContent('₹133.04');
  });

  it('lists deliveries in the order given (date order from the query)', async () => {
    await renderWithProviders(<MonthContent summary={example} deliveries={rows} />);
    expect(screen.getByText(/2027-03-02/)).toBeOnTheScreen();
    expect(screen.getByText(/2027-03-09/)).toBeOnTheScreen();
    expect(screen.getByText('cheaper')).toBeOnTheScreen();
  });

  it('shows zero totals and dashes for an empty month', async () => {
    await renderWithProviders(
      <MonthContent
        summary={{
          total_tankers: 0,
          total_cost_paise: 0,
          total_litres: 0,
          avg_rate_paise: null,
          cost_per_kl_paise: null,
        }}
        deliveries={[]}
      />,
    );
    expect(screen.getByTestId('sum-tankers')).toHaveTextContent('0');
    expect(screen.getByTestId('sum-average')).toHaveTextContent('–');
    expect(screen.getByTestId('sum-per-kl')).toHaveTextContent('–');
    expect(screen.getByTestId('empty')).toBeOnTheScreen();
  });
});

describe('MonthPicker', () => {
  it('shows the month and calls previous and next', async () => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    await renderWithProviders(
      <MonthPicker month="2027-03-01" onPrevious={onPrevious} onNext={onNext} />,
    );
    expect(screen.getByTestId('month-label')).toHaveTextContent('March 2027');
    await fireEvent.press(screen.getByTestId('month-previous'));
    await fireEvent.press(screen.getByTestId('month-next'));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

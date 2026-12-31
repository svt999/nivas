import { screen } from '@testing-library/react-native';

import { BillList, GenerateBar, type BillLine } from '@/features/billing/components/BillList';

import { renderWithProviders } from '../../testUtils';

const bill: BillLine = {
  flat_id: 'f1',
  flat_number: 'A-1',
  digits: 5,
  previous_reading: 0,
  current_reading: 15000,
  litres_used: 15000,
  fixed_maintenance_paise: 100000,
  water_charge_paise: 210000,
  total_paise: 310000,
};

describe('BillList', () => {
  it('shows reading, litres, water, fixed maintenance and total', async () => {
    await renderWithProviders(<BillList bills={[bill]} />);
    expect(screen.getByText(/00000 to 15000 · 15,000 L/)).toBeOnTheScreen();
    expect(screen.getByTestId('water-A-1')).toHaveTextContent('₹2,100');
    expect(screen.getByText('Fixed maintenance')).toBeOnTheScreen();
    expect(screen.getByText('₹1,000')).toBeOnTheScreen();
    expect(screen.getByTestId('total-A-1')).toHaveTextContent('₹3,100');
  });

  it('shows an empty state', async () => {
    await renderWithProviders(<BillList bills={[]} />);
    expect(screen.getByTestId('no-bills')).toBeOnTheScreen();
  });
});

describe('GenerateBar', () => {
  it('is disabled with the reason when tanker entries are missing', async () => {
    await renderWithProviders(
      <GenerateBar missing={[]} hasTankerEntries={false} onGenerate={jest.fn()} />,
    );
    expect(screen.getByTestId('generate-reason')).toHaveTextContent(
      "Add this month's tanker deliveries before generating bills.",
      { exact: false },
    );
    expect(screen.getByTestId('generate')).toBeDisabled();
  });

  it('lists the flats that still need a reading', async () => {
    await renderWithProviders(
      <GenerateBar missing={['A-2', 'A-3']} hasTankerEntries onGenerate={jest.fn()} />,
    );
    expect(screen.getByTestId('generate-reason')).toHaveTextContent(
      'Enter readings for: A-2, A-3.',
      { exact: false },
    );
    expect(screen.getByTestId('generate')).toBeDisabled();
  });

  it('is enabled when the month is ready, and says Regenerate when bills exist', async () => {
    await renderWithProviders(
      <GenerateBar missing={[]} hasTankerEntries regenerate onGenerate={jest.fn()} />,
    );
    expect(screen.queryByTestId('generate-reason')).toBeNull();
    expect(screen.getByTestId('generate')).toBeEnabled();
    expect(screen.getByText('Regenerate bills')).toBeOnTheScreen();
  });
});

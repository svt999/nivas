import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AmcForm } from '@/features/amc/components/AmcForm';
import { MarkPaidDialog } from '@/features/amc/components/MarkPaidDialog';

import { renderWithProviders } from '../../testUtils';

const contract = { start_date: '2026-01-01', end_date: '2026-12-31' };

describe('MarkPaidDialog', () => {
  it('pays within the term without changing the contract dates', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <MarkPaidDialog
        visible
        contract={contract}
        today="2026-12-20"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.queryByTestId('late-note')).toBeNull();
    await fireEvent.press(screen.getByTestId('confirm-paid'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toEqual({
      paidOn: '2026-12-20',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    });
  });

  it('pre-fills a new one-year term from a payment after the end date', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <MarkPaidDialog
        visible
        contract={contract}
        today="2026-12-20"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Payment date'), '2027-02-15');
    expect(await screen.findByTestId('late-note')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByLabelText('New start date').props.value).toBe('2027-02-15'),
    );
    expect(screen.getByLabelText('New end date').props.value).toBe('2028-02-14');

    await fireEvent.press(screen.getByTestId('confirm-paid'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toEqual({
      paidOn: '2027-02-15',
      startDate: '2027-02-15',
      endDate: '2028-02-14',
    });
  });

  it('lets the admin change the pre-filled term', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <MarkPaidDialog
        visible
        contract={contract}
        today="2027-02-15"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText('New start date').props.value).toBe('2027-02-15'),
    );
    await fireEvent.changeText(screen.getByLabelText('New start date'), '2027-03-01');
    await fireEvent.changeText(screen.getByLabelText('New end date'), '2028-02-29');
    await fireEvent.press(screen.getByTestId('confirm-paid'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toMatchObject({
      startDate: '2027-03-01',
      endDate: '2028-02-29',
    });
  });

  it('refuses a new term that ends before it starts', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <MarkPaidDialog
        visible
        contract={contract}
        today="2027-02-15"
        onDismiss={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText('New end date').props.value).toBe('2028-02-14'),
    );
    await fireEvent.changeText(screen.getByLabelText('New end date'), '2027-02-01');
    await fireEvent.press(screen.getByTestId('confirm-paid'));
    expect(await screen.findByText('End date must be after the start date.')).toBeOnTheScreen();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('AmcForm', () => {
  const defaults = {
    amcType: '',
    vendor: '',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    amount: '',
    note: '',
  };

  it('requires a type, vendor and amount, and an end after the start', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<AmcForm defaults={defaults} onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByLabelText('End date'), '2026-12-31');
    await fireEvent.press(screen.getByTestId('save'));
    expect(await screen.findByText('Choose Lift or Generator.')).toBeOnTheScreen();
    expect(screen.getByText('Enter the vendor name.')).toBeOnTheScreen();
    expect(screen.getByText('End date must be after the start date.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a valid lift contract', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<AmcForm defaults={defaults} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByTestId('type-lift'));
    await fireEvent.changeText(screen.getByLabelText('Vendor'), 'ABC Elevators');
    await fireEvent.changeText(screen.getByLabelText('Contract amount'), '36000');
    await fireEvent.press(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      amcType: 'lift',
      vendor: 'ABC Elevators',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      amount: '36000',
      note: '',
    });
  });
});

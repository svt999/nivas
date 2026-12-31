import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DeliveryForm } from '@/features/tankers/components/DeliveryForm';

import { pickDate, renderWithProviders } from '../../testUtils';

const defaults = { date: '2027-03-05', rate: '1400', capacityKl: '10' };

async function type(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

describe('DeliveryForm', () => {
  it('shows the pre-filled rate, capacity and date', async () => {
    await renderWithProviders(
      <DeliveryForm month="2027-03-01" defaults={defaults} onSubmit={jest.fn()} />,
    );
    expect(screen.getByLabelText('Rate per tanker').props.value).toBe('1400');
    expect(screen.getByLabelText('Capacity per tanker (KL)').props.value).toBe('10');
    expect(screen.getByLabelText('Delivery date').props.value).toBe('05 Mar 2027');
  });

  it('shows validation messages and does not submit invalid data', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <DeliveryForm month="2027-03-01" defaults={defaults} onSubmit={onSubmit} />,
    );

    await fireEvent.press(screen.getByTestId('save'));

    expect(await screen.findByText('Enter a whole number of tankers.')).toBeOnTheScreen();
    expect(screen.getByText('Enter the vendor name.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('picks the date from a calendar limited to the selected month', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <DeliveryForm month="2027-03-01" defaults={defaults} onSubmit={onSubmit} />,
    );
    await pickDate('Delivery date', '2027-04-01');
    expect(screen.getByLabelText('Delivery date').props.value).toBe('05 Mar 2027');
    await pickDate('Delivery date', '2027-02-31');
    expect(screen.getByLabelText('Delivery date').props.value).toBe('05 Mar 2027');
    await pickDate('Delivery date', '2027-03-31');
    expect(screen.getByLabelText('Delivery date').props.value).toBe('31 Mar 2027');

    await type('Number of tankers', '2');
    await type('Vendor', 'V');
    await fireEvent.press(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ date: '2027-03-31' });
  });

  it('submits with only the count and vendor typed, keeping the pre-filled values', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <DeliveryForm month="2027-03-01" defaults={defaults} onSubmit={onSubmit} />,
    );

    await type('Number of tankers', '15');
    await type('Vendor', ' Sri Water ');
    await fireEvent.press(screen.getByTestId('save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      date: '2027-03-05',
      tankerCount: '15',
      rate: '1400',
      capacityKl: '10',
      vendor: 'Sri Water',
      note: '',
    });
  });

  it('lets the admin change the rate and capacity for one entry', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <DeliveryForm month="2027-03-01" defaults={defaults} onSubmit={onSubmit} />,
    );

    await type('Number of tankers', '8');
    await type('Vendor', 'Cheap Tankers');
    await type('Rate per tanker', '1200');
    await type('Capacity per tanker (KL)', '7.5');
    await fireEvent.press(screen.getByTestId('save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ rate: '1200', capacityKl: '7.5' });
  });

  it('shows the server error message', async () => {
    await renderWithProviders(
      <DeliveryForm
        month="2027-03-01"
        defaults={defaults}
        onSubmit={jest.fn()}
        serverError="This month is closed and can't be changed."
      />,
    );
    expect(screen.getByTestId('server-error')).toHaveTextContent(
      "This month is closed and can't be changed.",
      { exact: false },
    );
  });
});

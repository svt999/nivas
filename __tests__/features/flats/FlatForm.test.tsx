import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { FlatForm } from '@/features/flats/components/FlatForm';

import { renderWithProviders } from '../../testUtils';

async function type(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

describe('FlatForm', () => {
  it('pre-fills meter digits from the block default', async () => {
    await renderWithProviders(<FlatForm defaultDigits={6} onSubmit={jest.fn()} />);
    expect(screen.getByLabelText('Meter digits').props.value).toBe('6');
  });

  it('shows validation messages and does not submit invalid data', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<FlatForm defaultDigits={5} onSubmit={onSubmit} />);

    await type('Owner email (optional)', 'not-an-email');
    await type('Starting reading (litres)', '123456');
    await fireEvent.press(screen.getByTestId('save'));

    expect(await screen.findByText('Enter a flat number.')).toBeOnTheScreen();
    expect(screen.getByText("Enter the owner's name.")).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.getByText('A 5-digit meter reads at most 99999.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid values with the chosen action', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<FlatForm defaultDigits={5} onSubmit={onSubmit} />);

    await type('Flat number', 'A-101');
    await type('Owner name', 'Ravi');
    await type('Starting reading (litres)', '01234');
    await fireEvent.press(screen.getByTestId('save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      flatNumber: 'A-101',
      ownerName: 'Ravi',
      meterDigits: '5',
      startingReading: '01234',
    });
    expect(onSubmit.mock.calls[0][1]).toBe('save');
  });

  it('shows the server error message', async () => {
    await renderWithProviders(
      <FlatForm
        defaultDigits={5}
        onSubmit={jest.fn()}
        serverError="Flat A-101 already exists in this block."
      />,
    );
    expect(screen.getByTestId('server-error')).toHaveTextContent(
      'Flat A-101 already exists in this block.',
      { exact: false },
    );
  });
});

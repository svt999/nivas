import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ApartmentForm } from '@/features/platform/components/ApartmentForm';

import { renderWithProviders } from '../../testUtils';

async function type(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

describe('ApartmentForm', () => {
  it('shows validation messages and does not submit invalid data', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<ApartmentForm onSubmit={onSubmit} />);

    await type('Apartment admin email (optional)', 'not-an-email');
    await fireEvent.press(screen.getByTestId('save'));

    expect(await screen.findByText('Enter the apartment name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter the apartment address.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed values', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(<ApartmentForm onSubmit={onSubmit} />);

    await type('Apartment name', ' Green Park ');
    await type('Address', '1 Lake Road');
    await type('Apartment admin email (optional)', 'Admin@Example.com');
    await fireEvent.press(screen.getByTestId('save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: 'Green Park',
      address: '1 Lake Road',
      adminEmail: 'admin@example.com',
    });
  });

  it('shows the server error message', async () => {
    await renderWithProviders(
      <ApartmentForm onSubmit={jest.fn()} serverError="You don't have permission to do this." />,
    );
    expect(screen.getByTestId('server-error')).toHaveTextContent(
      "You don't have permission to do this.",
      { exact: false },
    );
  });
});

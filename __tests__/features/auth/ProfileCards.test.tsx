import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { NameCard } from '@/features/auth/NameCard';
import { SetPasswordCard } from '@/features/auth/SetPasswordCard';

import { renderWithProviders } from '../../testUtils';

const mockUpdate = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { updateUser: (a: unknown) => mockUpdate(a) } },
}));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ name: 'Asha Rao' }),
}));

beforeEach(() => mockUpdate.mockReset().mockResolvedValue({ error: null }));

// Feature 017 (FR-031): these used to be shown in red.
describe('profile cards', () => {
  it('shows "Name saved." as a success message', async () => {
    await renderWithProviders(<NameCard />);
    await fireEvent.press(screen.getByTestId('save-name'));
    const message = await screen.findByTestId('name-message');
    expect(within(message).getByText('Name saved.')).toBeOnTheScreen();
    expect(within(message).getByLabelText('Success:')).toBeOnTheScreen();
  });

  it('shows a failed name save as an error', async () => {
    mockUpdate.mockResolvedValue({ error: { message: 'x' } });
    await renderWithProviders(<NameCard />);
    await fireEvent.press(screen.getByTestId('save-name'));
    const message = await screen.findByTestId('name-message');
    expect(within(message).getByLabelText('Error:')).toBeOnTheScreen();
  });

  it('shows "Password saved…" as a success message', async () => {
    await renderWithProviders(<SetPasswordCard />);
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret123');
    await fireEvent.changeText(screen.getByTestId('field-confirm'), 'secret123');
    await fireEvent.press(screen.getByTestId('save-password'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    const message = await screen.findByTestId('password-message');
    expect(
      within(message).getByText('Password saved. You can now sign in with it.'),
    ).toBeOnTheScreen();
    expect(within(message).getByLabelText('Success:')).toBeOnTheScreen();
  });
});

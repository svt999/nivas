import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import SignInScreen from '../../../app/(auth)/sign-in';
import { renderWithProviders } from '../../testUtils';

jest.mock('expo-linking', () => ({ createURL: () => 'nivas://' }));

const mockPassword = jest.fn();
const mockOtp = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (a: unknown) => mockPassword(a),
      signInWithOtp: (a: unknown) => mockOtp(a),
      verifyOtp: (a: unknown) => mockVerify(a),
      signInWithOAuth: jest.fn(),
    },
  },
}));

beforeEach(() => {
  mockPassword.mockReset().mockResolvedValue({ error: null });
  mockOtp.mockReset().mockResolvedValue({ error: null });
  mockVerify.mockReset().mockResolvedValue({ error: null });
});

describe('SignInScreen', () => {
  it('signs in with email and password', async () => {
    await renderWithProviders(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('field-email'), 'A@X.in');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret123');
    await fireEvent.press(screen.getByTestId('sign-in-password'));
    await waitFor(() =>
      expect(mockPassword).toHaveBeenCalledWith({ email: 'a@x.in', password: 'secret123' }),
    );
  });

  it('asks for a password when it is empty', async () => {
    await renderWithProviders(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('field-email'), 'a@x.in');
    await fireEvent.press(screen.getByTestId('sign-in-password'));
    expect(await screen.findByText(/Enter your password/)).toBeOnTheScreen();
    expect(mockPassword).not.toHaveBeenCalled();
  });

  it('sends a code, then verifies it', async () => {
    await renderWithProviders(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('field-email'), 'a@x.in');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(await screen.findByText(/6-digit code to a@x.in/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('field-code'), '123456');
    await fireEvent.press(screen.getByTestId('verify-code'));
    await waitFor(() =>
      expect(mockVerify).toHaveBeenCalledWith({ email: 'a@x.in', token: '123456', type: 'email' }),
    );
  });

  it('rejects a malformed code without calling the server', async () => {
    await renderWithProviders(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('field-email'), 'a@x.in');
    await fireEvent.press(screen.getByTestId('send-code'));
    await fireEvent.changeText(await screen.findByTestId('field-code'), '12');
    await fireEvent.press(screen.getByTestId('verify-code'));
    expect(await screen.findByText(/Enter the 6-digit code/)).toBeOnTheScreen();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('shows a friendly error for a wrong password', async () => {
    mockPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await renderWithProviders(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('field-email'), 'a@x.in');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'nope');
    await fireEvent.press(screen.getByTestId('sign-in-password'));
    expect(await screen.findByText(/Wrong email or password/)).toBeOnTheScreen();
  });
});

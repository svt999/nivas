import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { TransferScreen } from '@/features/transfer/TransferScreen';

import { renderWithProviders } from '../../testUtils';

jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ userId: 'me' }) }));

const mockMine = jest.fn();
const mockCandidates = jest.fn();
const mockRequest = jest.fn();
jest.mock('@/features/transfer/api', () => ({
  useMyTransfers: () => mockMine(),
  useCandidates: () => mockCandidates(),
  useTransferHistory: () => ({
    data: [
      {
        id: 'h1',
        status: 'declined',
        from_name: 'Asha Rao',
        to_name: 'Ravi K',
        created_at: '2026-12-01T05:00:00Z',
        expires_at: '2026-12-08T05:00:00Z',
        ended_at: '2026-12-02T05:00:00Z',
        resent_from: null,
      },
    ],
  }),
  useRequestTransfer: () => ({ mutateAsync: mockRequest, isPending: false }),
}));

const BLOCK = 'b1';

beforeEach(() => {
  mockRequest.mockReset().mockResolvedValue('r2');
  mockMine.mockReturnValue({ data: [] });
  mockCandidates.mockReturnValue({
    isPending: false,
    data: [{ user_id: 'u2', name: 'Ravi K', email: 'ravi@example.com', flats: 'A-2' }],
  });
});

describe('TransferScreen', () => {
  it('lists members and sends a request after confirmation', async () => {
    await renderWithProviders(<TransferScreen scope="block" scopeId={BLOCK} />);
    expect(screen.getByText('Ravi K · A-2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('transfer-send'));
    expect(screen.getByText('Choose who should take over.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('transfer-candidate-u2'));
    await fireEvent.press(screen.getByTestId('transfer-send'));
    await fireEvent.press(screen.getByTestId('transfer-send-confirm'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith({
        scope: 'block',
        scopeId: BLOCK,
        toUserId: 'u2',
        resentFrom: null,
      }),
    );
    expect(await screen.findByTestId('transfer-sent')).toBeOnTheScreen();
  });

  it('shows the database refusal', async () => {
    mockRequest.mockRejectedValueOnce({ message: 'TRANSFER_PENDING', code: 'P0001' });
    await renderWithProviders(<TransferScreen scope="block" scopeId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('transfer-candidate-u2'));
    await fireEvent.press(screen.getByTestId('transfer-send'));
    await fireEvent.press(screen.getByTestId('transfer-send-confirm'));
    expect(await screen.findByTestId('transfer-send-error')).toHaveTextContent(
      /already waiting for an answer/,
    );
  });

  it('shows the pending request instead of the form', async () => {
    mockMine.mockReturnValue({
      data: [
        {
          id: 'r1',
          scope: 'block',
          apartment_id: 'a1',
          block_id: BLOCK,
          scope_name: 'block A',
          direction: 'from',
          other_user_id: 'u2',
          other_name: 'Ravi K',
          status: 'pending',
          created_at: '2026-12-28T00:00:00Z',
          expires_at: '2027-01-04T00:00:00Z',
        },
      ],
    });
    await renderWithProviders(<TransferScreen scope="block" scopeId={BLOCK} />);
    expect(screen.getByTestId('transfer-pending')).toBeOnTheScreen();
    expect(screen.queryByTestId('transfer-send')).toBeNull();
  });

  it('offers Resend after a declined request, linked to it', async () => {
    mockMine.mockReturnValue({
      data: [
        {
          id: 'r0',
          scope: 'block',
          apartment_id: 'a1',
          block_id: BLOCK,
          scope_name: 'block A',
          direction: 'resend',
          other_user_id: 'u2',
          other_name: 'Ravi K',
          status: 'declined',
          created_at: '2026-12-01T00:00:00Z',
          expires_at: '2026-12-08T00:00:00Z',
        },
      ],
    });
    await renderWithProviders(<TransferScreen scope="block" scopeId={BLOCK} />);
    expect(screen.getByTestId('transfer-resend-note')).toHaveTextContent(/was declined/);
    expect(screen.getByText('Declined')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('transfer-candidate-u2'));
    await fireEvent.press(screen.getByTestId('transfer-send'));
    await fireEvent.press(screen.getByTestId('transfer-send-confirm'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({ resentFrom: 'r0' })),
    );
  });
});

import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SecretaryScreen } from '@/features/secretary/SecretaryScreen';

import { pickDate, renderWithProviders } from '../../testUtils';

jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));

const mockCurrent = jest.fn();
const mockAppoint = jest.fn();
const mockUpdate = jest.fn();
const mockRemove = jest.fn();
jest.mock('@/features/secretary/api', () => ({
  useBlockSecretary: () => mockCurrent(),
  useSecretaryCandidates: () => ({
    isPending: false,
    data: [
      { user_id: 'u1', name: 'Ravi K', flat_numbers: ['A-1'] },
      { user_id: 'u2', name: 'Meena', flat_numbers: ['A-2'] },
    ],
  }),
  useAppointSecretary: () => ({ mutateAsync: mockAppoint, isPending: false }),
  useUpdateSecretary: () => ({ mutateAsync: mockUpdate, isPending: false }),
  useRemoveSecretary: () => ({ mutateAsync: mockRemove, isPending: false }),
}));

const BLOCK = 'b1';
const appointed = {
  membership_id: 'm1',
  user_id: 'u1',
  name: 'Ravi K',
  flat_numbers: ['A-1'],
  permissions: { readings: true, tankers: true, expenses: false, payments: false, bills: false },
  ends_on: null,
  appointed_at: '2026-12-01T05:00:00Z',
};

beforeEach(() => {
  mockAppoint.mockReset().mockResolvedValue('m2');
  mockUpdate.mockReset().mockResolvedValue(null);
  mockRemove.mockReset().mockResolvedValue(null);
  mockCurrent.mockReturnValue({ isPending: false, data: null });
});

describe('SecretaryScreen: appoint (US1)', () => {
  it('shows five permissions with meter readings ticked', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    expect(screen.getByText('Appoint a secretary')).toBeOnTheScreen();
    const labels = {
      readings: 'Enter meter readings',
      tankers: 'Add tanker entries',
      expenses: 'Add expenses',
      payments: 'Verify payments',
      bills: 'Generate bills',
    };
    for (const label of Object.values(labels)) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText(labels.readings)).toBeChecked();
    expect(screen.getByLabelText(labels.tankers)).not.toBeChecked();
  });

  it('needs a member and at least one permission', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('secretary-save'));
    expect(await screen.findByText('Choose who should be the secretary.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('secretary-candidate-u1'));
    await fireEvent.press(screen.getByTestId('secretary-permission-readings'));
    await fireEvent.press(screen.getByTestId('secretary-save'));
    expect(await screen.findByText('Choose at least one permission.')).toBeOnTheScreen();
    expect(mockAppoint).not.toHaveBeenCalled();
  });

  it('appoints with the chosen permissions and end date', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('secretary-candidate-u2'));
    await fireEvent.press(screen.getByTestId('secretary-permission-tankers'));
    await pickDate('Access ends on', '2099-03-31');
    await fireEvent.press(screen.getByTestId('secretary-save'));
    await waitFor(() =>
      expect(mockAppoint).toHaveBeenCalledWith({
        userId: 'u2',
        permissions: {
          readings: true,
          tankers: true,
          expenses: false,
          payments: false,
          bills: false,
        },
        endsOn: '2099-03-31',
      }),
    );
    expect(await screen.findByText('Secretary appointed.')).toBeOnTheScreen();
  });

  it('shows the database refusal', async () => {
    mockAppoint.mockRejectedValueOnce({ message: 'NOT_ELIGIBLE', code: 'P0001' });
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('secretary-candidate-u1'));
    await fireEvent.press(screen.getByTestId('secretary-save'));
    expect(await screen.findByTestId('secretary-error')).toHaveTextContent(/cannot take over/);
  });
});

describe('SecretaryScreen: change or remove (US2)', () => {
  beforeEach(() => mockCurrent.mockReturnValue({ isPending: false, data: appointed }));

  it('fills in the current secretary and saves changes', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    expect(screen.getByTestId('secretary-name')).toHaveTextContent('Ravi K · A-1');
    expect(screen.getByLabelText('Add tanker entries')).toBeChecked();
    await fireEvent.press(screen.getByTestId('secretary-permission-tankers'));
    await fireEvent.press(screen.getByTestId('secretary-save'));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith({
        permissions: {
          readings: true,
          tankers: false,
          expenses: false,
          payments: false,
          bills: false,
        },
        endsOn: null,
      }),
    );
  });

  it('asks before removing', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('secretary-remove'));
    expect(screen.getByText('Remove the secretary?')).toBeOnTheScreen();
    expect(mockRemove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('secretary-confirm'));
    await waitFor(() => expect(mockRemove).toHaveBeenCalled());
  });

  it('asks before replacing with someone else', async () => {
    await renderWithProviders(<SecretaryScreen blockId={BLOCK} />);
    await fireEvent.press(screen.getByTestId('secretary-replace'));
    await fireEvent.press(screen.getByTestId('secretary-candidate-u2'));
    await fireEvent.press(screen.getByTestId('secretary-save'));
    expect(screen.getByText('Replace the secretary?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('secretary-confirm'));
    await waitFor(() =>
      expect(mockAppoint).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u2' })),
    );
  });
});

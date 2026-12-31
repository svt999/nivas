// T058: block settings screen (US4).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import BlockSettingsScreen from '../../../app/(app)/blocks/[blockId]/settings';
import { renderWithProviders } from '../../testUtils';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ blockId: 'blk-a' }),
  useRouter: () => ({ push: jest.fn() }),
}));

const mockAccess = jest.fn();
jest.mock('@/features/scope/ScopeProvider', () => ({
  useBlockAccess: () => mockAccess(),
}));

const mockMutateAsync = jest.fn();
const mockRow = {
  apartment_id: 'apt-x',
  block_id: 'blk-a',
  fixed_maintenance_paise: 120000,
  tanker_capacity_litres: 10000,
  tanker_rate_paise: 140000,
  meter_digits: 5,
  billing_day: 1,
  fixed_maintenance_overridden: true,
  tanker_capacity_overridden: false,
  tanker_rate_overridden: false,
  meter_digits_overridden: false,
  billing_day_overridden: false,
};
jest.mock('@/features/settings/api', () => ({
  useEffectiveBlockSettings: () => ({ isPending: false, error: null, data: mockRow }),
  useSetBlockSettings: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));

const admin = { blockId: 'blk-a', blockName: 'A', isAdmin: true, role: 'block_admin' };
const owner = { blockId: 'blk-a', blockName: 'A', isAdmin: false, role: 'owner' };

describe('Block settings screen', () => {
  beforeEach(() => {
    mockMutateAsync.mockReset().mockResolvedValue(undefined);
    mockAccess.mockReturnValue(admin);
  });

  it('shows each value with where it comes from', async () => {
    await renderWithProviders(<BlockSettingsScreen />);
    expect(screen.getByTestId('value-fixed_maintenance')).toHaveTextContent('₹1,200');
    expect(screen.getByTestId('source-fixed_maintenance')).toHaveTextContent('Overridden');
    expect(screen.getByTestId('value-tanker_rate')).toHaveTextContent('₹1,400');
    expect(screen.getByTestId('source-tanker_rate')).toHaveTextContent('From apartment');
    expect(screen.getByTestId('value-tanker_capacity')).toHaveTextContent('10 KL');
    expect(screen.getByTestId('value-billing_day')).toHaveTextContent('Day 1');
  });

  it('offers "Use apartment value" only for overridden settings', async () => {
    await renderWithProviders(<BlockSettingsScreen />);
    expect(screen.getByTestId('inherit-fixed_maintenance')).toBeOnTheScreen();
    expect(screen.queryByTestId('inherit-tanker_rate')).toBeNull();
  });

  it('"Use apartment value" clears only that override', async () => {
    await renderWithProviders(<BlockSettingsScreen />);
    await fireEvent.press(screen.getByTestId('inherit-fixed_maintenance'));
    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith({
        fixedMaintenance: '',
        tankerCapacityKl: '',
        tankerRate: '',
        meterDigits: '',
        billingDay: '',
      }),
    );
    expect(await screen.findByTestId('settings-message')).toHaveTextContent(
      'Fixed monthly maintenance now uses the apartment value.',
      { exact: false },
    );
  });

  it('changing one setting keeps the other overrides', async () => {
    await renderWithProviders(<BlockSettingsScreen />);
    await fireEvent.press(screen.getByTestId('edit-billing_day'));
    await fireEvent.changeText(screen.getByLabelText('Billing day of the month'), '10');
    await fireEvent.press(screen.getByTestId('save-setting'));
    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith({
        fixedMaintenance: '1200',
        tankerCapacityKl: '',
        tankerRate: '',
        meterDigits: '',
        billingDay: '10',
      }),
    );
  });

  it('refuses an out-of-range value in the editor', async () => {
    await renderWithProviders(<BlockSettingsScreen />);
    await fireEvent.press(screen.getByTestId('edit-billing_day'));
    await fireEvent.changeText(screen.getByLabelText('Billing day of the month'), '30');
    await fireEvent.press(screen.getByTestId('save-setting'));
    expect(await screen.findByText('Billing day must be between 1 and 28.')).toBeOnTheScreen();
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it('owners see only fixed maintenance and billing day, read-only', async () => {
    mockAccess.mockReturnValue(owner);
    await renderWithProviders(<BlockSettingsScreen />);
    expect(screen.getByTestId('value-fixed_maintenance')).toHaveTextContent('₹1,200');
    expect(screen.getByTestId('value-billing_day')).toHaveTextContent('Day 1');
    expect(screen.queryByTestId('setting-tanker_rate')).toBeNull();
    expect(screen.queryByTestId('setting-tanker_capacity')).toBeNull();
    expect(screen.queryByTestId('setting-meter_digits')).toBeNull();
    expect(screen.queryByTestId('edit-fixed_maintenance')).toBeNull();
    expect(screen.queryByTestId('source-fixed_maintenance')).toBeNull();
  });
});

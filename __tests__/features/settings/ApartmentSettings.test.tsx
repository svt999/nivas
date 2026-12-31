// T051: apartment settings screen.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import ApartmentSettingsScreen from '../../../app/(app)/apartment/settings';
import { renderWithProviders } from '../../testUtils';

const mockScope = {
  loading: false,
  current: null as unknown,
};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/scope/ScopeProvider', () => ({
  useScope: () => mockScope,
}));

const mockMutateAsync = jest.fn();
const mockSettings = {
  apartment_id: 'apt-x',
  fixed_maintenance_paise: 100000,
  tanker_capacity_litres: 10000,
  tanker_rate_paise: null,
  meter_digits: 5,
  billing_day: 1,
};
jest.mock('@/features/settings/api', () => ({
  useApartmentSettings: () => ({ isPending: false, error: null, data: mockSettings }),
  useSetApartmentSettings: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));

const apartmentAdmin = {
  apartmentId: 'apt-x',
  apartmentName: 'Green Park',
  isApartmentAdmin: true,
};

async function type(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

describe('Apartment settings screen', () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    mockScope.current = apartmentAdmin;
  });

  it('shows the defaults and that the tanker rate is not set', async () => {
    await renderWithProviders(<ApartmentSettingsScreen />);
    expect(screen.getByLabelText('Fixed monthly maintenance').props.value).toBe('1000');
    expect(screen.getByLabelText('Tanker capacity').props.value).toBe('10');
    expect(screen.getByLabelText('Tanker rate (per tanker)').props.value).toBe('');
    expect(screen.getByText(/^Not set\./)).toBeOnTheScreen();
    expect(screen.getByLabelText('Meter digits').props.value).toBe('5');
    expect(screen.getByLabelText('Billing day of the month').props.value).toBe('1');
  });

  it('shows range errors and does not save', async () => {
    await renderWithProviders(<ApartmentSettingsScreen />);
    await type('Billing day of the month', '31');
    await type('Tanker capacity', '60');
    await fireEvent.press(screen.getByTestId('save-settings'));
    expect(await screen.findByText('Billing day must be between 1 and 28.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tanker capacity must be more than 0 KL and at most 50 KL, with up to 3 decimals.',
      ),
    ).toBeOnTheScreen();
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it('saves amounts as text, exactly as typed', async () => {
    mockMutateAsync.mockResolvedValue(undefined);
    await renderWithProviders(<ApartmentSettingsScreen />);
    await type('Fixed monthly maintenance', '1000.50');
    await type('Tanker rate (per tanker)', '1400');
    await fireEvent.press(screen.getByTestId('save-settings'));
    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith({
        fixedMaintenance: '1000.50',
        tankerCapacityKl: '10',
        tankerRate: '1400',
        meterDigits: '5',
        billingDay: '1',
      }),
    );
    expect(await screen.findByTestId('settings-message')).toHaveTextContent(
      'Saved. Blocks without their own value now use these settings.',
      { exact: false },
    );
  });

  it('shows a server error in plain language', async () => {
    mockMutateAsync.mockRejectedValue({
      code: 'P0001',
      message: 'INVALID_SETTING',
      details: '{"setting":"tanker_rate"}',
    });
    await renderWithProviders(<ApartmentSettingsScreen />);
    await type('Tanker rate (per tanker)', '1400');
    await fireEvent.press(screen.getByTestId('save-settings'));
    expect(await screen.findByTestId('settings-message')).toHaveTextContent(
      'Tanker rate must be ₹0 or more, with up to 2 decimals.',
      { exact: false },
    );
  });

  it('is closed to anyone who is not the apartment admin', async () => {
    mockScope.current = { ...apartmentAdmin, isApartmentAdmin: false };
    await renderWithProviders(<ApartmentSettingsScreen />);
    expect(screen.getByText('No access')).toBeOnTheScreen();
  });
});

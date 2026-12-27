import { screen } from '@testing-library/react-native';

import FlatListScreen from '../../../app/(app)/blocks/[blockId]/flats/index';
import { renderWithProviders } from '../../testUtils';

const mockAccess = jest.fn();
const mockScope = {
  loading: false,
  current: null as unknown,
  setBlock: jest.fn(),
  options: [] as unknown[],
};
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ blockId: 'blk-a' }),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

jest.mock('@/features/scope/ScopeProvider', () => ({
  useScope: () => mockScope,
  useBlockAccess: () => mockAccess(),
}));

const mockFlats = [
  { id: '1', block_id: 'blk-a', flat_number: 'A-101', owner_name: 'Ravi', is_active: true },
  { id: '2', block_id: 'blk-a', flat_number: 'A-102', owner_name: 'Sita', is_active: false },
];
const mockAdminRows = mockFlats.map((f) => ({
  ...f,
  apartment_id: 'apt',
  email: `${f.owner_name.toLowerCase()}@example.com`,
  mobile: '+919876543210',
  meter_digits: 5,
  starting_reading: 0,
  meter_locked: false,
  invitation_status: 'not_invited',
}));

jest.mock('@/features/flats/api', () => {
  const actual = jest.requireActual('@/features/flats/api');
  return {
    ...actual,
    useFlats: (_b: string, enabled: boolean) =>
      enabled
        ? {
            isPending: false,
            isRefetching: false,
            refetch: jest.fn(),
            data: mockFlats,
            error: null,
          }
        : { isPending: true },
    useFlatAdminList: (_b: string, enabled: boolean) =>
      enabled
        ? {
            isPending: false,
            isRefetching: false,
            refetch: jest.fn(),
            data: mockAdminRows,
            error: null,
          }
        : { isPending: true },
  };
});

const owner = { blockId: 'blk-a', isAdmin: false, role: 'owner' };
const admin = { blockId: 'blk-a', isAdmin: true, role: 'block_admin' };

describe('Flat list screen', () => {
  beforeEach(() => {
    mockScope.current = { blockId: 'blk-a' };
  });

  it('shows flats to an owner without contact details or an Add button', async () => {
    mockAccess.mockReturnValue(owner);
    await renderWithProviders(<FlatListScreen />);

    expect(screen.getByText('A-101')).toBeOnTheScreen();
    expect(screen.getByText('Sita')).toBeOnTheScreen();
    expect(screen.getByText('Inactive')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-flat')).toBeNull();
    expect(screen.queryByText(/@example.com/)).toBeNull();
    expect(screen.queryByText(/\+91/)).toBeNull();
  });

  it('gives admins the Add flat button', async () => {
    mockAccess.mockReturnValue(admin);
    await renderWithProviders(<FlatListScreen />);

    expect(screen.getByTestId('add-flat')).toBeOnTheScreen();
    expect(screen.getByText('2 flats')).toBeOnTheScreen();
  });

  it('refuses a block the user has no access to', async () => {
    mockAccess.mockReturnValue(null);
    await renderWithProviders(<FlatListScreen />);

    expect(screen.getByText('No access')).toBeOnTheScreen();
    expect(screen.queryByText('A-101')).toBeNull();
  });
});

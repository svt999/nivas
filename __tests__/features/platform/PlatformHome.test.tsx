import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { PlatformHome } from '@/features/platform/PlatformHome';

import { renderWithProviders } from '../../testUtils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ email: 'super@example.com', signOut: jest.fn() }),
}));

const mockOverview = jest.fn();
const mockList = jest.fn();
const mockSetStatus = jest.fn();
jest.mock('@/features/platform/api', () => ({
  usePlatformOverview: () => mockOverview(),
  useApartmentList: () => mockList(),
  useSetApartmentStatus: () => ({ mutateAsync: mockSetStatus }),
}));

const apartments = [
  {
    id: 'a1',
    name: 'Green Park',
    address: '1 Lake Road',
    status: 'active',
    plan: 'free',
    admin_email: 'admin@x.in',
  },
  {
    id: 'a2',
    name: 'Hill View',
    address: null,
    status: 'suspended',
    plan: 'paid',
    admin_email: null,
  },
];

beforeEach(() => {
  mockPush.mockClear();
  mockSetStatus.mockReset().mockResolvedValue(undefined);
  mockOverview.mockReturnValue({
    data: { apartments: 2, blocks: 5, flats: 120000, active_users: 80 },
  });
  mockList.mockReturnValue({ isPending: false, data: apartments });
});

describe('PlatformHome', () => {
  it('shows only counts and the apartment list', async () => {
    await renderWithProviders(<PlatformHome />);
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('2');
    expect(screen.getByTestId('count-blocks')).toHaveTextContent('5');
    expect(screen.getByTestId('count-flats')).toHaveTextContent('1,20,000');
    expect(screen.getByTestId('count-users')).toHaveTextContent('80');
    expect(screen.getByText('Green Park')).toBeOnTheScreen();
    expect(screen.getByText('Active')).toBeOnTheScreen();
    expect(screen.getByText('Suspended')).toBeOnTheScreen();
    expect(screen.getByText(/Admin: admin@x.in/)).toBeOnTheScreen();
    expect(screen.getByText(/No admin yet/)).toBeOnTheScreen();
  });

  it('opens Add apartment', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('add-apartment'));
    expect(mockPush).toHaveBeenCalledWith('/admin/apartments/new');
  });

  it('suspends an active apartment after confirmation', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a1'));
    expect(await screen.findByText('Suspend Green Park?')).toBeOnTheScreen();
    expect(screen.getByText(/All its data is kept/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('status-confirm'));
    await waitFor(() =>
      expect(mockSetStatus).toHaveBeenCalledWith({ apartmentId: 'a1', status: 'suspended' }),
    );
  });

  it('reactivates a suspended apartment', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a2'));
    expect(await screen.findByText('Reactivate Hill View?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('status-confirm'));
    await waitFor(() =>
      expect(mockSetStatus).toHaveBeenCalledWith({ apartmentId: 'a2', status: 'active' }),
    );
  });

  it('does not change anything when cancelled', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a1'));
    await fireEvent.press(await screen.findByText('Cancel'));
    expect(mockSetStatus).not.toHaveBeenCalled();
  });

  it('shows the load error', async () => {
    mockOverview.mockReturnValue({ error: { message: 'NOT_ALLOWED' } });
    mockList.mockReturnValue({ isPending: false, data: [] });
    await renderWithProviders(<PlatformHome />);
    expect(screen.getByText("You don't have permission to do this.")).toBeOnTheScreen();
  });

  it('shows an empty state with no apartments', async () => {
    mockList.mockReturnValue({ isPending: false, data: [] });
    await renderWithProviders(<PlatformHome />);
    expect(screen.getByTestId('no-apartments')).toBeOnTheScreen();
  });
});

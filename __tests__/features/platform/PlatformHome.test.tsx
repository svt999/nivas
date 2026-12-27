import { useQueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Portal, Text } from 'react-native-paper';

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
const mockAssign = jest.fn();
jest.mock('@/features/platform/api', () => ({
  usePlatformOverview: () => mockOverview(),
  useApartmentList: () => mockList(),
  useSetApartmentStatus: () => ({ mutateAsync: mockSetStatus }),
  useAssignApartmentAdmin: () => ({ mutateAsync: mockAssign, isPending: false }),
}));

const apartments = [
  {
    id: 'a1',
    name: 'Green Park',
    address: '1 Lake Road',
    status: 'active',
    plan: 'free',
    admin_email: 'admin@x.in',
    pending_admin_email: null,
  },
  {
    id: 'a2',
    name: 'Hill View',
    address: null,
    status: 'suspended',
    plan: 'paid',
    admin_email: null,
    pending_admin_email: null,
  },
];

function QueryClientPortalProbe() {
  useQueryClient();
  return <Text testID="query-client-portal">available</Text>;
}

beforeEach(() => {
  mockPush.mockClear();
  mockSetStatus.mockReset().mockResolvedValue(undefined);
  mockAssign.mockReset().mockResolvedValue({ invitationId: 'i1', emailSent: true });
  mockOverview.mockReturnValue({
    data: { apartments: 2, blocks: 5, flats: 120000, active_users: 80 },
  });
  mockList.mockReturnValue({ isPending: false, data: apartments });
});

describe('PlatformHome', () => {
  it('provides the query client to content rendered through a Paper portal', async () => {
    await renderWithProviders(
      <Portal>
        <QueryClientPortalProbe />
      </Portal>,
    );
    expect(await screen.findByTestId('query-client-portal')).toHaveTextContent('available');
  });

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
    await fireEvent.press(await screen.findByTestId('toggle-status'));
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
    await fireEvent.press(await screen.findByTestId('toggle-status'));
    expect(await screen.findByText('Reactivate Hill View?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('status-confirm'));
    await waitFor(() =>
      expect(mockSetStatus).toHaveBeenCalledWith({ apartmentId: 'a2', status: 'active' }),
    );
  });

  it('does not change anything when cancelled', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a1'));
    await fireEvent.press(await screen.findByTestId('toggle-status'));
    await fireEvent.press(await screen.findByText('Cancel'));
    expect(mockSetStatus).not.toHaveBeenCalled();
  });

  it('invites an apartment admin from the manage dialog', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a2'));
    expect(await screen.findByTestId('admin-line')).toHaveTextContent('No admin yet');
    await fireEvent.changeText(screen.getByTestId('field-email'), 'New@X.in');
    await fireEvent.press(screen.getByTestId('invite-admin'));
    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('new@x.in'));
    expect(await screen.findByText('Invitation sent.')).toBeOnTheScreen();
  });

  it('says so when the invitation email could not be sent', async () => {
    mockAssign.mockResolvedValue({ invitationId: 'i1', emailSent: false });
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a2'));
    await fireEvent.changeText(await screen.findByTestId('field-email'), 'new@x.in');
    await fireEvent.press(screen.getByTestId('invite-admin'));
    expect(await screen.findByText(/could not be sent/)).toBeOnTheScreen();
  });

  it('rejects an invalid admin email', async () => {
    await renderWithProviders(<PlatformHome />);
    await fireEvent.press(screen.getByTestId('apartment-a2'));
    await fireEvent.changeText(await screen.findByTestId('field-email'), 'nope');
    await fireEvent.press(screen.getByTestId('invite-admin'));
    expect(await screen.findByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(mockAssign).not.toHaveBeenCalled();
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

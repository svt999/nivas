import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ApartmentDetailScreen } from '@/features/platform/ApartmentDetailScreen';
import { ApartmentsScreen } from '@/features/platform/ApartmentsScreen';
import { AuditScreen } from '@/features/platform/AuditScreen';
import type { ApartmentDetail } from '@/features/platform/directory';

import { pickDate, renderWithProviders } from '../../testUtils';

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }) }));
jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));

const mockApartments = jest.fn();
const mockDetail = jest.fn();
const mockAudit = jest.fn();
const mockMutations: Record<string, jest.Mock> = {};
const mutation = (name: string) => () => {
  mockMutations[name] ??= jest.fn().mockResolvedValue(undefined);
  return { mutateAsync: mockMutations[name], isPending: false };
};
jest.mock('@/features/platform/directory', () => ({
  usePlatformApartments: (search: string) => mockApartments(search),
  useApartmentDetail: () => mockDetail(),
  useAuditLog: (filters: unknown) => mockAudit(filters),
  useAddUser: mutation('addUser'),
  useUpdateUser: mutation('updateUser'),
  useAddRole: mutation('addRole'),
  useEndRole: mutation('endRole'),
  useMoveUser: mutation('moveUser'),
  useReassignAdmin: mutation('reassign'),
  useUserAuthAction: mutation('authAction'),
}));
jest.mock('@/features/platform/acting', () => ({
  useStartActing: () => {
    mockMutations.startActing ??= jest.fn().mockResolvedValue(undefined);
    return { mutateAsync: mockMutations.startActing, isPending: false };
  },
}));

const X = 'aaaaaaaa-0000-4000-8000-000000000001';
const BLOCK_A = 'bbbbbbbb-0000-4000-8000-000000000001';
const FLAT_A1 = 'cccccccc-0000-4000-8000-000000000001';
const FLAT_A2 = 'cccccccc-0000-4000-8000-000000000002';
const ASHA = 'dddddddd-0000-4000-8000-000000000001';
const RAVI = 'dddddddd-0000-4000-8000-000000000002';

const detail: ApartmentDetail = {
  apartment: { id: X, name: 'Green Park', address: '1 Lake Road', plan: 'free', status: 'active' },
  blocks: [{ id: BLOCK_A, name: 'A', flats: 2 }],
  flats: [
    { id: FLAT_A1, block_id: BLOCK_A, block_name: 'A', flat_number: 'A-1', owner_name: 'Asha Rao' },
    { id: FLAT_A2, block_id: BLOCK_A, block_name: 'A', flat_number: 'A-2', owner_name: 'Ravi K' },
  ],
  users: [
    {
      user_id: ASHA,
      email: 'asha@example.com',
      name: 'Asha Rao',
      mobile: '+919876543210',
      last_sign_in_at: '2026-12-28T05:00:00Z',
      status: 'active',
      roles: [
        {
          membership_id: 'm1',
          role: 'block_admin',
          block_id: BLOCK_A,
          block_name: 'A',
          flat_id: null,
          flat_number: null,
        },
        {
          membership_id: 'm2',
          role: 'owner',
          block_id: BLOCK_A,
          block_name: 'A',
          flat_id: FLAT_A1,
          flat_number: 'A-1',
        },
      ],
    },
    {
      user_id: RAVI,
      email: 'ravi@example.com',
      name: 'Ravi K',
      mobile: null,
      last_sign_in_at: null,
      status: 'invited',
      roles: [
        {
          membership_id: 'm3',
          role: 'owner',
          block_id: BLOCK_A,
          block_name: 'A',
          flat_id: FLAT_A2,
          flat_number: 'A-2',
        },
      ],
    },
  ],
  invitations: [],
};

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  for (const k of Object.keys(mockMutations)) delete mockMutations[k];
  mockApartments.mockReturnValue({
    isPending: false,
    data: [
      {
        id: X,
        name: 'Green Park',
        address: null,
        plan: 'paid',
        status: 'active',
        blocks: 2,
        flats: 1200,
        users: 34,
        admin_email: 'admin@x.in',
        pending_admin_email: null,
      },
    ],
  });
  mockDetail.mockReturnValue({ data: detail });
  mockAudit.mockReturnValue({ isPending: false, data: { pages: [[]] }, hasNextPage: false });
});

describe('ApartmentsScreen', () => {
  it('lists apartments with counts in Indian format, plan and status', async () => {
    await renderWithProviders(<ApartmentsScreen />);
    expect(screen.getByText('Green Park')).toBeOnTheScreen();
    expect(screen.getByText('2 blocks · 1,200 flats · 34 users')).toBeOnTheScreen();
    expect(screen.getByText('Paid plan')).toBeOnTheScreen();
    expect(screen.getByText('Active')).toBeOnTheScreen();
  });

  it('searches by name and opens an apartment', async () => {
    await renderWithProviders(<ApartmentsScreen />);
    await fireEvent.changeText(screen.getByTestId('apartment-search'), 'green');
    expect(mockApartments).toHaveBeenLastCalledWith('green');
    await fireEvent.press(screen.getByTestId(`apartment-${X}`));
    expect(mockPush).toHaveBeenCalledWith(`/admin/apartments/${X}`);
  });
});

describe('ApartmentDetailScreen', () => {
  it('shows each user once with all roles, mobile and last sign-in', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    expect(screen.getByText('Block admin · A')).toBeOnTheScreen();
    expect(screen.getByText('Owner · A-1')).toBeOnTheScreen();
    expect(screen.getByText(/\+919876543210/)).toBeOnTheScreen();
    expect(screen.getByText(/Last sign-in 28 Dec 2026, 10:30/)).toBeOnTheScreen();
    expect(screen.getByText('Not signed in yet')).toBeOnTheScreen();
    expect(screen.getAllByText('Asha Rao')).toHaveLength(1);
  });

  it('acts as admin and returns to the home screen', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    await fireEvent.press(screen.getByTestId('act-as-admin'));
    await waitFor(() => expect(mockMutations.startActing).toHaveBeenCalledWith(X));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('edits a user, refusing a mobile number that does not start with 6-9', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    await fireEvent.press(screen.getByTestId(`user-${RAVI}`));
    await fireEvent.press(screen.getByTestId('action-edit'));
    await fireEvent.changeText(screen.getByTestId('edit-mobile'), '5876543210');
    await fireEvent.press(screen.getByTestId('edit-save'));
    expect(
      await screen.findByText('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.'),
    ).toBeOnTheScreen();
    expect(mockMutations.updateUser).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('edit-mobile'), '9876500000');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(() =>
      expect(mockMutations.updateUser).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Ravi K',
          mobile: '9876500000',
          email: 'ravi@example.com',
        }),
      ),
    );
  });

  it('reassigns the block admin to an owner of that block', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    await fireEvent.press(screen.getByTestId(`block-${BLOCK_A}`));
    await fireEvent.press(screen.getByTestId(`reassign-pick-${RAVI}`));
    await fireEvent.press(screen.getByTestId('reassign-pick-confirm'));
    await waitFor(() =>
      expect(mockMutations.reassign).toHaveBeenCalledWith({
        scope: 'block',
        scopeId: BLOCK_A,
        toUserId: RAVI,
      }),
    );
  });

  it('shows the database refusal when a change is not allowed', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    mockMutations.authAction!.mockRejectedValueOnce({ message: 'LAST_ADMIN', code: 'P0001' });
    await fireEvent.press(screen.getByTestId(`user-${ASHA}`));
    await fireEvent.press(screen.getByTestId('action-deactivate'));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    expect(await screen.findByTestId('confirm-error')).toHaveTextContent(/needs an admin/);
  });

  it('adds a user: an owner needs a flat', async () => {
    await renderWithProviders(<ApartmentDetailScreen apartmentId={X} />);
    mockMutations.addUser!.mockResolvedValueOnce(true);
    await fireEvent.press(screen.getByTestId('add-user'));
    await fireEvent.changeText(screen.getByTestId('add-email'), 'New@Example.com');
    await fireEvent.press(screen.getByTestId('add-save'));
    expect(await screen.findByText('Choose the flat.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId(`add-flat-${FLAT_A2}`));
    await fireEvent.press(screen.getByTestId('add-save'));
    await waitFor(() =>
      expect(mockMutations.addUser).toHaveBeenCalledWith({
        email: 'new@example.com',
        role: 'owner',
        blockId: '',
        flatId: FLAT_A2,
      }),
    );
  });
});

describe('AuditScreen', () => {
  it('shows entries with old and new values and the acting flag', async () => {
    mockAudit.mockReturnValue({
      isPending: false,
      hasNextPage: true,
      fetchNextPage: jest.fn(),
      data: {
        pages: [
          [
            {
              id: 7,
              created_at: '2026-12-28T05:00:00Z',
              actor_email: 'super@example.com',
              acting: true,
              apartment_id: X,
              apartment_name: 'Green Park',
              action: 'apartments.update',
              entity: 'apartments',
              old_values: { status: 'active' },
              new_values: { status: 'suspended' },
            },
          ],
        ],
      },
    });
    await renderWithProviders(<AuditScreen />);
    expect(screen.getByText('Changed apartments')).toBeOnTheScreen();
    expect(screen.getByText('status: active → suspended')).toBeOnTheScreen();
    expect(screen.getByText(/28 Dec 2026, 10:30 · Green Park/)).toBeOnTheScreen();
    expect(screen.getByText('Acting as admin')).toBeOnTheScreen();
    expect(screen.getByTestId('audit-more')).toBeOnTheScreen();
  });

  it('filters by date range', async () => {
    await renderWithProviders(<AuditScreen />);
    await pickDate('From', '2026-12-01');
    await waitFor(() =>
      expect(mockAudit).toHaveBeenLastCalledWith({ apartmentId: '', from: '2026-12-01', to: '' }),
    );
    expect(screen.getByTestId('audit-empty')).toBeOnTheScreen();
  });
});

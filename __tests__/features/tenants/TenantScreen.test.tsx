import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import type { FlatTenancy } from '@/features/tenants/api';
import { TenantScreen } from '@/features/tenants/TenantScreen';
import { AppError } from '@/lib/errors';

import { renderWithProviders } from '../../testUtils';

jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));

const mockTenancy = jest.fn();
const mockSave = jest.fn();
const mockInvite = jest.fn();
const mockEnd = jest.fn();
jest.mock('@/features/tenants/api', () => ({
  useFlatTenancy: () => mockTenancy(),
  useSaveTenant: () => ({ mutateAsync: mockSave, isPending: false }),
  useInviteTenant: () => ({ mutateAsync: mockInvite, isPending: false }),
  useEndTenancy: () => ({ mutateAsync: mockEnd, isPending: false }),
}));

const ravi: FlatTenancy = {
  tenancy_id: 't1',
  tenant_name: 'Ravi',
  email: 'ravi@example.com',
  mobile: null,
  payer_setting: 'tenant',
  started_at: '2026-12-01T00:00:00Z',
  invitation_status: 'invited',
  invitation_expires_at: '2027-01-08T00:00:00Z',
  unpaid_paise: 310000,
};
const show = (data: FlatTenancy | null, isAdmin = true) => {
  mockTenancy.mockReturnValue({ isPending: false, error: null, data });
  return renderWithProviders(<TenantScreen flatId="f1" isAdmin={isAdmin} />);
};
const message = (type: string, text: string) =>
  expect(within(screen.getByTestId(`message-${type}`)).getByText(text)).toBeOnTheScreen();
const type = (field: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${field}`), text);

beforeEach(() => {
  mockSave.mockReset().mockResolvedValue(undefined);
  mockInvite.mockReset().mockResolvedValue({ status: 'invited' });
  mockEnd.mockReset().mockResolvedValue(undefined);
});

describe('TenantScreen: adding a tenant', () => {
  const open = async () => {
    await show(null);
    expect(screen.queryByTestId('tenant-card')).toBeNull();
    await fireEvent(screen.getByTestId('tenant-switch'), 'valueChange', true);
  };

  it('saves and invites when there is an email', async () => {
    await open();
    await type('name', 'Ravi');
    expect(within(screen.getByTestId('tenant-save')).getByText('Save')).toBeOnTheScreen();
    await type('email', 'Ravi@example.com');
    expect(screen.getByText('Save and invite')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tenant-save'));
    await waitFor(() => message('success', 'Invitation sent to ravi@example.com'));
    expect(mockSave).toHaveBeenCalledWith({
      tenancyId: null,
      values: expect.objectContaining({ name: 'Ravi', payer: 'tenant' }),
    });
    expect(mockInvite).toHaveBeenCalledTimes(1);
  });

  it('saves without an email, sends nothing and warns', async () => {
    await open();
    await type('name', 'Ravi');
    await fireEvent.press(screen.getByTestId('tenant-save'));
    await waitFor(() =>
      message('warning', 'Tenant saved but not invited because no email was entered'),
    );
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockInvite).not.toHaveBeenCalled();
  });

  it('warns when the tenant is saved but the email fails', async () => {
    mockInvite.mockRejectedValue(new AppError({ error: 'EMAIL_FAILED' }));
    await open();
    await type('name', 'Ravi');
    await type('email', 'ravi@example.com');
    await fireEvent.press(screen.getByTestId('tenant-save'));
    await waitFor(() =>
      message(
        'warning',
        "Tenant saved, but the invitation couldn't be sent. Tap Resend invitation.",
      ),
    );
  });

  it('shows a server error as a message and under its field', async () => {
    mockSave.mockRejectedValue(new AppError({ message: 'TENANT_IS_OWNER' }));
    await open();
    await type('name', 'Ravi');
    await type('email', 'owner@example.com');
    await fireEvent.press(screen.getByTestId('tenant-save'));
    const text = "The tenant's email must be different from the owner's.";
    await waitFor(() => message('error', text));
    expect(within(screen.getByTestId('error-email')).getByText(text)).toBeOnTheScreen();
    expect(mockInvite).not.toHaveBeenCalled();
  });

  it('points to fields that need fixing', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('tenant-save'));
    await waitFor(() => message('error', 'Check the highlighted fields.'));
    expect(
      within(screen.getByTestId('error-name')).getByText("Enter the tenant's name."),
    ).toBeOnTheScreen();
    expect(mockSave).not.toHaveBeenCalled();
  });
});

describe('TenantScreen: a saved tenant', () => {
  it('shows the invitation status and resends', async () => {
    await show(ravi);
    expect(screen.getByTestId('invitation-invited')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tenant-resend'));
    await waitFor(() => message('success', 'Invitation sent to ravi@example.com'));
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('keeps the email of a tenant who has joined, and has nothing to resend', async () => {
    await show({ ...ravi, invitation_status: 'joined' });
    expect(screen.getByTestId('field-email')).toBeDisabled();
    expect(screen.queryByTestId('tenant-resend')).toBeNull();
  });

  it('changes who pays without a new invitation', async () => {
    await show(ravi);
    await fireEvent.press(screen.getByTestId('tenant-payer-split'));
    await fireEvent.press(screen.getByTestId('tenant-save'));
    await waitFor(() => message('success', 'Tenant saved.'));
    expect(mockSave).toHaveBeenCalledWith({
      tenancyId: 't1',
      values: expect.objectContaining({ payer: 'split' }),
    });
    expect(mockInvite).not.toHaveBeenCalled();
  });

  it('asks before ending when the switch is turned off', async () => {
    await show(ravi);
    await fireEvent(screen.getByTestId('tenant-switch'), 'valueChange', false);
    expect(mockEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId('end-tenancy-unpaid')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('end-tenancy-confirm'));
    await waitFor(() => message('success', 'Tenancy ended. Ravi no longer has access.'));
    expect(mockEnd).toHaveBeenCalledWith('t1');
  });

  it('shows the change history to admins only', async () => {
    const view = await show(ravi);
    expect(screen.getByTestId('history-toggle')).toBeOnTheScreen();
    await view.unmount();
    await show(ravi, false);
    expect(screen.queryByTestId('history-toggle')).toBeNull();
  });
});

import {
  handleSendStaffInvite,
  type PreparedStaffInvitation,
  type StaffInviteDeps,
} from '../../supabase/functions/send-staff-invite/handler';

const ID = '0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f';
const prepared: PreparedStaffInvitation = {
  invitation_id: ID,
  email: 'admin@example.com',
  expires_at: '2027-01-01T10:00:00Z',
  role: 'apartment_admin',
  apartment_name: 'Green Park',
  block_name: null,
};

function makeDeps(overrides: Partial<StaffInviteDeps> = {}) {
  return {
    appUrl: 'https://nivas.example',
    prepareInvitation: jest.fn().mockResolvedValue({ data: prepared, error: null }),
    inviteNewUser: jest.fn().mockResolvedValue({ error: null }),
    sendMagicLink: jest.fn().mockResolvedValue({ error: null }),
    log: jest.fn(),
    ...overrides,
  } as StaffInviteDeps & {
    prepareInvitation: jest.Mock;
    inviteNewUser: jest.Mock;
    sendMagicLink: jest.Mock;
  };
}

describe('handleSendStaffInvite', () => {
  it('rejects a missing or malformed invitation id', async () => {
    const deps = makeDeps();
    expect((await handleSendStaffInvite({}, deps)).status).toBe(400);
    expect((await handleSendStaffInvite({ invitationId: 'x' }, deps)).status).toBe(400);
    expect(deps.prepareInvitation).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_ALLOWED', 403],
    ['TOO_SOON', 429],
  ])('maps %s from the database to %i and sends no email', async (code, status) => {
    const deps = makeDeps({
      prepareInvitation: jest
        .fn()
        .mockResolvedValue({ data: null, error: { code: 'P0001', message: code } }),
    });
    expect(await handleSendStaffInvite({ invitationId: ID }, deps)).toEqual({
      status,
      body: { error: code },
    });
    expect(deps.inviteNewUser).not.toHaveBeenCalled();
  });

  it('invites a new user and reports success', async () => {
    const deps = makeDeps();
    expect(await handleSendStaffInvite({ invitationId: ID }, deps)).toEqual({
      status: 200,
      body: { status: 'invited', expiresAt: prepared.expires_at },
    });
    expect(deps.sendMagicLink).not.toHaveBeenCalled();
  });

  it('sends a magic link when the email already has an account, with the same response', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({ error: { code: 'email_exists', message: 'x' } }),
    });
    const result = await handleSendStaffInvite({ invitationId: ID }, deps);
    expect(result.status).toBe(200);
    expect(deps.sendMagicLink).toHaveBeenCalledWith('admin@example.com', 'https://nivas.example');
  });

  it('keeps the invitation and reports EMAIL_FAILED when the email cannot be sent', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({ error: { message: 'smtp down' } }),
    });
    expect(await handleSendStaffInvite({ invitationId: ID }, deps)).toEqual({
      status: 502,
      body: { error: 'EMAIL_FAILED' },
    });
  });
});

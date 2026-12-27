// T038: send-owner-invite handler with mocked clients (Jest instead of Deno; Deno is not used in CI).
import {
  handleSendOwnerInvite,
  type InviteDeps,
  type PreparedInvitation,
} from '../../supabase/functions/send-owner-invite/handler';

const FLAT_ID = '0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f';
const prepared: PreparedInvitation = {
  invitation_id: '1b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f',
  email: 'ravi@example.com',
  expires_at: '2027-01-01T10:00:00Z',
  flat_number: 'A-101',
  apartment_name: 'Green Park',
  block_name: 'A',
};

function makeDeps(overrides: Partial<InviteDeps> = {}): InviteDeps & {
  prepareInvitation: jest.Mock;
  inviteNewUser: jest.Mock;
  sendMagicLink: jest.Mock;
} {
  return {
    appUrl: 'https://nivas.example',
    prepareInvitation: jest.fn().mockResolvedValue({ data: prepared, error: null }),
    inviteNewUser: jest.fn().mockResolvedValue({ error: null }),
    sendMagicLink: jest.fn().mockResolvedValue({ error: null }),
    log: jest.fn(),
    ...overrides,
  } as never;
}

describe('handleSendOwnerInvite', () => {
  it('rejects a missing or malformed flat id', async () => {
    const deps = makeDeps();
    expect(await handleSendOwnerInvite({}, deps)).toEqual({
      status: 400,
      body: { error: 'BAD_REQUEST' },
    });
    expect(await handleSendOwnerInvite({ flatId: 'x' }, deps)).toEqual({
      status: 400,
      body: { error: 'BAD_REQUEST' },
    });
    expect(deps.prepareInvitation).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_ALLOWED', 403],
    ['NO_EMAIL', 422],
    ['TOO_SOON', 429],
  ])('maps %s from the database to %i and sends no email', async (code, status) => {
    const deps = makeDeps({
      prepareInvitation: jest
        .fn()
        .mockResolvedValue({ data: null, error: { code: 'P0001', message: code } }),
    });
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status,
      body: { error: code },
    });
    expect(deps.inviteNewUser).not.toHaveBeenCalled();
    expect(deps.sendMagicLink).not.toHaveBeenCalled();
  });

  it('treats an empty result (flat not visible to the caller) as NOT_ALLOWED', async () => {
    const deps = makeDeps({
      prepareInvitation: jest.fn().mockResolvedValue({ data: null, error: null }),
    });
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status: 403,
      body: { error: 'NOT_ALLOWED' },
    });
  });

  it('returns 500 for an unexpected database error', async () => {
    const deps = makeDeps({
      prepareInvitation: jest
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'connection reset' } }),
    });
    expect((await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).status).toBe(500);
  });

  it('invites a new user with the flat details and the app link', async () => {
    const deps = makeDeps();
    const result = await handleSendOwnerInvite({ flatId: FLAT_ID }, deps);
    expect(result).toEqual({
      status: 200,
      body: { status: 'invited', expiresAt: prepared.expires_at },
    });
    expect(deps.prepareInvitation).toHaveBeenCalledWith(FLAT_ID);
    expect(deps.inviteNewUser).toHaveBeenCalledWith('ravi@example.com', 'https://nivas.example', {
      flat_number: 'A-101',
      apartment_name: 'Green Park',
      block_name: 'A',
    });
    expect(deps.sendMagicLink).not.toHaveBeenCalled();
  });

  it('sends a magic link when the email is already registered', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({
        error: { code: 'email_exists', status: 422, message: 'already registered' },
      }),
    });
    const result = await handleSendOwnerInvite({ flatId: FLAT_ID }, deps);
    expect(result.status).toBe(200);
    expect(deps.sendMagicLink).toHaveBeenCalledWith('ravi@example.com', 'https://nivas.example');
  });

  it('returns 502 EMAIL_FAILED when sending fails (the invitation row is kept)', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({ error: { status: 500, message: 'SMTP error' } }),
    });
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status: 502,
      body: { error: 'EMAIL_FAILED' },
    });
    expect(deps.prepareInvitation).toHaveBeenCalledTimes(1);
  });

  it('returns 502 when the magic link for an existing user fails', async () => {
    const deps = makeDeps({
      inviteNewUser: jest
        .fn()
        .mockResolvedValue({ error: { code: 'email_exists', message: 'exists' } }),
      sendMagicLink: jest.fn().mockResolvedValue({ error: { status: 500, message: 'SMTP error' } }),
    });
    expect((await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).status).toBe(502);
  });
});

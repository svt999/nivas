// Feature 017 T017: send-tenant-invite shares the owner handler; these are the tenant replies.
import {
  handleSendOwnerInvite,
  type InviteDeps,
} from '../../supabase/functions/send-owner-invite/handler';

const FLAT_ID = '0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f';

function makeDeps(overrides: Partial<InviteDeps> = {}) {
  return {
    appUrl: 'https://nivas.example',
    prepareInvitation: jest.fn().mockResolvedValue({
      data: {
        invitation_id: 'i1',
        email: 'ravi@example.com',
        expires_at: '2027-01-08T10:00:00Z',
        flat_number: 'A-101',
        apartment_name: 'Green Park',
        block_name: 'A',
      },
      error: null,
    }),
    inviteNewUser: jest.fn().mockResolvedValue({ error: null }),
    sendMagicLink: jest.fn().mockResolvedValue({ error: null }),
    log: jest.fn(),
    ...overrides,
  };
}

describe('tenant invitation replies', () => {
  it('emails the tenant and says until when the invitation lasts', async () => {
    const deps = makeDeps();
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status: 200,
      body: { status: 'invited', expiresAt: '2027-01-08T10:00:00Z' },
    });
    expect(deps.inviteNewUser).toHaveBeenCalledWith(
      'ravi@example.com',
      'https://nivas.example',
      expect.objectContaining({ flat_number: 'A-101' }),
    );
  });

  it.each([
    ['TENANT_HAS_ROLE', 409],
    ['TENANCY_ENDED', 409],
    ['NOT_FOUND', 404],
    ['NOT_ALLOWED', 403],
    ['NO_EMAIL', 422],
    ['TOO_SOON', 429],
  ])('replies %s with %i and sends no email', async (code, status) => {
    const deps = makeDeps({
      prepareInvitation: jest.fn().mockResolvedValue({ data: null, error: { message: code } }),
    });
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status,
      body: { error: code },
    });
    expect(deps.inviteNewUser).not.toHaveBeenCalled();
  });

  it('replies 502 when the email could not be sent', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({ error: { message: 'SMTP down' } }),
    });
    expect(await handleSendOwnerInvite({ flatId: FLAT_ID }, deps)).toEqual({
      status: 502,
      body: { error: 'EMAIL_FAILED' },
    });
  });
});

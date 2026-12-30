import {
  handlePlatformUserAuth,
  type PlatformUserAuthDeps,
} from '../../supabase/functions/platform-user-auth/handler';

const USER = '0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f';
const APT = '1b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f';

function makeDeps(overrides: Partial<PlatformUserAuthDeps> = {}) {
  return {
    appUrl: 'https://nivas.example',
    userInfo: jest.fn().mockResolvedValue({
      data: { email: 'owner@example.com', last_sign_in_at: null, apartment_id: APT },
      error: null,
    }),
    invitationEmail: jest.fn().mockResolvedValue({
      data: { email: 'new@example.com', apartment_id: APT },
      error: null,
    }),
    endMemberships: jest.fn().mockResolvedValue({ error: null }),
    logEvent: jest.fn().mockResolvedValue({ error: null }),
    updateUser: jest.fn().mockResolvedValue({ error: null }),
    inviteNewUser: jest.fn().mockResolvedValue({ error: null }),
    sendMagicLink: jest.fn().mockResolvedValue({ error: null }),
    ...overrides,
  } as PlatformUserAuthDeps & Record<string, jest.Mock>;
}

describe('platform-user-auth handler', () => {
  it('refuses a malformed request', async () => {
    const deps = makeDeps();
    expect((await handlePlatformUserAuth({ action: 'deactivate', userId: 'x' }, deps)).status).toBe(
      400,
    );
    expect((await handlePlatformUserAuth({ action: 'nope', userId: USER }, deps)).body.error).toBe(
      'INVALID_REQUEST',
    );
    expect((await handlePlatformUserAuth(null, deps)).status).toBe(400);
  });

  it('refuses a caller who is not a platform admin (database check)', async () => {
    const deps = makeDeps({
      userInfo: jest.fn().mockResolvedValue({ data: null, error: { message: 'NOT_ALLOWED' } }),
    });
    const res = await handlePlatformUserAuth({ action: 'deactivate', userId: USER }, deps);
    expect(res).toEqual({ status: 403, body: { error: 'NOT_ALLOWED' } });
    expect(deps.updateUser).not.toHaveBeenCalled();
  });

  it('deactivates: ends memberships first, then blocks sign-in and logs', async () => {
    const deps = makeDeps();
    const res = await handlePlatformUserAuth({ action: 'deactivate', userId: USER }, deps);
    expect(res.status).toBe(200);
    expect(deps.endMemberships).toHaveBeenCalledWith(USER);
    expect(deps.updateUser).toHaveBeenCalledWith(USER, { ban_duration: '876000h' });
    expect(deps.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'user.sign_in_blocked', apartmentId: APT }),
    );
  });

  it('does not block sign-in when the database refuses (active admin)', async () => {
    const deps = makeDeps({
      endMemberships: jest.fn().mockResolvedValue({ error: { message: 'LAST_ADMIN' } }),
    });
    const res = await handlePlatformUserAuth({ action: 'deactivate', userId: USER }, deps);
    expect(res).toEqual({ status: 409, body: { error: 'LAST_ADMIN' } });
    expect(deps.updateUser).not.toHaveBeenCalled();
  });

  it('reactivates', async () => {
    const deps = makeDeps();
    await handlePlatformUserAuth({ action: 'reactivate', userId: USER }, deps);
    expect(deps.updateUser).toHaveBeenCalledWith(USER, { ban_duration: 'none' });
  });

  it('changes email with old and new values logged', async () => {
    const deps = makeDeps();
    const res = await handlePlatformUserAuth(
      { action: 'change_email', userId: USER, email: ' New@Example.com ' },
      deps,
    );
    expect(res.status).toBe(200);
    expect(deps.updateUser).toHaveBeenCalledWith(USER, {
      email: 'new@example.com',
      email_confirm: true,
    });
    expect(deps.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'user.email_changed',
        old: { email: 'owner@example.com' },
        next: { email: 'new@example.com' },
      }),
    );
  });

  it('refuses a bad or taken email', async () => {
    expect(
      (
        await handlePlatformUserAuth(
          { action: 'change_email', userId: USER, email: 'bad' },
          makeDeps(),
        )
      ).body.error,
    ).toBe('INVALID_EMAIL');
    const taken = makeDeps({
      updateUser: jest.fn().mockResolvedValue({ error: { code: 'email_exists', message: 'x' } }),
    });
    expect(
      (
        await handlePlatformUserAuth(
          { action: 'change_email', userId: USER, email: 'a@b.co' },
          taken,
        )
      ).body.error,
    ).toBe('EMAIL_TAKEN');
  });

  it('resends an invite, falling back to a magic link for existing users', async () => {
    const deps = makeDeps({
      inviteNewUser: jest.fn().mockResolvedValue({ error: { status: 422, message: 'exists' } }),
    });
    const res = await handlePlatformUserAuth({ action: 'resend_invite', userId: USER }, deps);
    expect(res.status).toBe(200);
    expect(deps.sendMagicLink).toHaveBeenCalledWith(
      'owner@example.com',
      'https://nivas.example/sign-in',
    );
  });

  it('does not resend to someone who already signed in', async () => {
    const deps = makeDeps({
      userInfo: jest.fn().mockResolvedValue({
        data: { email: 'a@b.co', last_sign_in_at: '2026-12-01T00:00:00Z', apartment_id: APT },
        error: null,
      }),
    });
    const res = await handlePlatformUserAuth({ action: 'resend_invite', userId: USER }, deps);
    expect(res).toEqual({ status: 409, body: { error: 'ALREADY_JOINED' } });
  });

  it('sends a new invitation by id', async () => {
    const deps = makeDeps();
    const res = await handlePlatformUserAuth(
      { action: 'send_invite', kind: 'owner', invitationId: USER },
      deps,
    );
    expect(res.status).toBe(200);
    expect(deps.invitationEmail).toHaveBeenCalledWith('owner', USER);
    expect(deps.inviteNewUser).toHaveBeenCalledWith(
      'new@example.com',
      'https://nivas.example/sign-in',
    );
  });
});

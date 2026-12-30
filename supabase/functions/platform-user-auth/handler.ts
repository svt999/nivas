// Pure request logic for the platform-user-auth Edge Function (feature 012, contracts/rpc.md).
// Super admin only: deactivate / reactivate sign-in, change email, send or resend an invite.
// Every database call runs as the CALLER, so the platform-admin check happens in PostgreSQL.
// No Deno or Supabase imports here, so it can be unit-tested with injected fakes.

type DbError = { code?: string; message: string } | null;
type AuthError = { code?: string; status?: number; message: string } | null;

export type UserAuthInfo = {
  email: string;
  last_sign_in_at: string | null;
  apartment_id: string | null;
};

export type PlatformUserAuthDeps = {
  appUrl: string;
  /** public.platform_user_auth_info as the caller (raises NOT_ALLOWED for non-platform users). */
  userInfo: (userId: string) => Promise<{ data: UserAuthInfo | null; error: DbError }>;
  /** public.platform_invitation_email as the caller. */
  invitationEmail: (
    kind: 'owner' | 'staff',
    invitationId: string,
  ) => Promise<{ data: { email: string; apartment_id: string } | null; error: DbError }>;
  /** public.platform_end_memberships as the caller. */
  endMemberships: (userId: string) => Promise<{ error: DbError }>;
  /** public.platform_log_event as the caller. */
  logEvent: (event: {
    action: string;
    entity: string;
    entityId: string;
    apartmentId: string | null;
    old: Record<string, unknown> | null;
    next: Record<string, unknown> | null;
  }) => Promise<{ error: DbError }>;
  /** Service role: auth.admin.updateUserById. */
  updateUser: (
    userId: string,
    attributes: { ban_duration?: string; email?: string; email_confirm?: boolean },
  ) => Promise<{ error: AuthError }>;
  /** Service role: auth.admin.inviteUserByEmail. */
  inviteNewUser: (email: string, redirectTo: string) => Promise<{ error: AuthError }>;
  /** Magic-link email to an existing user. */
  sendMagicLink: (email: string, redirectTo: string) => Promise<{ error: AuthError }>;
  log?: (message: string, detail?: unknown) => void;
};

export type PlatformUserAuthResponse = { status: number; body: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Same rule as public.normalize_email: length by count, pattern for format only.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// About 100 years: Supabase has no permanent ban; reactivation sets 'none'.
const BAN_FOREVER = '876000h';

const DB_STATUS: Record<string, number> = {
  NOT_ALLOWED: 403,
  LAST_ADMIN: 409,
  NOT_FOUND: 404,
};

function dbFailure(error: NonNullable<DbError>): PlatformUserAuthResponse {
  const code = /^[A-Z_]+$/.test(error.message) ? error.message : 'SERVER_ERROR';
  return {
    status: DB_STATUS[code] ?? (code === 'SERVER_ERROR' ? 500 : 400),
    body: { error: code },
  };
}

function isExistingUser(error: AuthError): boolean {
  if (!error) return false;
  return (
    error.code === 'email_exists' ||
    error.status === 422 ||
    /already (been )?registered/i.test(error.message)
  );
}

export async function handlePlatformUserAuth(
  body: unknown,
  deps: PlatformUserAuthDeps,
): Promise<PlatformUserAuthResponse> {
  const input = (body ?? {}) as Record<string, unknown>;
  const action = input.action;
  const redirectTo = `${deps.appUrl}/sign-in`;

  if (action === 'send_invite') {
    const kind = input.kind;
    const invitationId = input.invitationId;
    if (
      (kind !== 'owner' && kind !== 'staff') ||
      typeof invitationId !== 'string' ||
      !UUID.test(invitationId)
    ) {
      return { status: 400, body: { error: 'INVALID_REQUEST' } };
    }
    const found = await deps.invitationEmail(kind, invitationId);
    if (found.error) return dbFailure(found.error);
    if (!found.data) return { status: 404, body: { error: 'NOT_FOUND' } };
    let sent = await deps.inviteNewUser(found.data.email, redirectTo);
    if (isExistingUser(sent.error)) sent = await deps.sendMagicLink(found.data.email, redirectTo);
    if (sent.error) {
      deps.log?.('invite failed', sent.error);
      return { status: 502, body: { error: 'EMAIL_FAILED' } };
    }
    await deps.logEvent({
      action: 'user.invite_sent',
      entity: `${kind}_invitations`,
      entityId: invitationId,
      apartmentId: found.data.apartment_id,
      old: null,
      next: { email: found.data.email },
    });
    return { status: 200, body: { status: 'sent' } };
  }

  const userId = input.userId;
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    return { status: 400, body: { error: 'INVALID_REQUEST' } };
  }
  const info = await deps.userInfo(userId);
  if (info.error) return dbFailure(info.error);
  if (!info.data) return { status: 404, body: { error: 'NOT_FOUND' } };
  const user = info.data;

  const done = async (
    logAction: string,
    old: Record<string, unknown> | null,
    next: Record<string, unknown> | null,
    status: string,
  ): Promise<PlatformUserAuthResponse> => {
    const logged = await deps.logEvent({
      action: logAction,
      entity: 'users',
      entityId: userId,
      apartmentId: user.apartment_id,
      old,
      next,
    });
    if (logged.error) deps.log?.('audit log failed', logged.error);
    return { status: 200, body: { status } };
  };

  switch (action) {
    case 'deactivate': {
      // Database first: refuses (LAST_ADMIN) before sign-in is blocked.
      const ended = await deps.endMemberships(userId);
      if (ended.error) return dbFailure(ended.error);
      const banned = await deps.updateUser(userId, { ban_duration: BAN_FOREVER });
      if (banned.error) return { status: 502, body: { error: 'AUTH_FAILED' } };
      return done(
        'user.sign_in_blocked',
        { status: 'active' },
        { status: 'deactivated' },
        'deactivated',
      );
    }
    case 'reactivate': {
      const unbanned = await deps.updateUser(userId, { ban_duration: 'none' });
      if (unbanned.error) return { status: 502, body: { error: 'AUTH_FAILED' } };
      return done(
        'user.reactivated',
        { status: 'deactivated' },
        { status: 'active' },
        'reactivated',
      );
    }
    case 'change_email': {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      if (email.length === 0 || email.length > 254 || !EMAIL.test(email)) {
        return { status: 400, body: { error: 'INVALID_EMAIL' } };
      }
      if (email === user.email) return { status: 200, body: { status: 'unchanged' } };
      const changed = await deps.updateUser(userId, { email, email_confirm: true });
      if (changed.error) {
        return {
          status: isExistingUser(changed.error) ? 409 : 502,
          body: { error: isExistingUser(changed.error) ? 'EMAIL_TAKEN' : 'AUTH_FAILED' },
        };
      }
      return done('user.email_changed', { email: user.email }, { email }, 'changed');
    }
    case 'resend_invite': {
      if (user.last_sign_in_at) return { status: 409, body: { error: 'ALREADY_JOINED' } };
      let sent = await deps.inviteNewUser(user.email, redirectTo);
      if (isExistingUser(sent.error)) sent = await deps.sendMagicLink(user.email, redirectTo);
      if (sent.error) return { status: 502, body: { error: 'EMAIL_FAILED' } };
      return done('user.invite_resent', null, { email: user.email }, 'sent');
    }
    default:
      return { status: 400, body: { error: 'INVALID_REQUEST' } };
  }
}

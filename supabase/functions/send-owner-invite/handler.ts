// Pure request logic for the send-owner-invite Edge Function (contracts/edge-function-send-owner-invite.md).
// No Deno or Supabase imports here, so it can be unit-tested with injected fakes.

export type PreparedInvitation = {
  invitation_id: string;
  email: string;
  expires_at: string;
  flat_number: string;
  apartment_name: string;
  block_name: string;
};

type DbError = { code?: string; message: string } | null;
type AuthError = { code?: string; status?: number; message: string } | null;

export type InviteDeps = {
  /** Calls the prepare_*_invitation function as the CALLER (RLS and rights checks apply). */
  prepareInvitation: (
    flatId: string,
  ) => Promise<{ data: PreparedInvitation | null; error: DbError }>;
  /** Service role: auth.admin.inviteUserByEmail. */
  inviteNewUser: (
    email: string,
    redirectTo: string,
    data: Record<string, string>,
  ) => Promise<{ error: AuthError }>;
  /** Sends a magic-link sign-in email to an existing user. */
  sendMagicLink: (email: string, redirectTo: string) => Promise<{ error: AuthError }>;
  appUrl: string;
  log?: (message: string, detail?: unknown) => void;
};

export type InviteResponse = { status: number; body: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DB_ERRORS: Record<string, number> = {
  NOT_ALLOWED: 403,
  // Tenant invitations only (send-tenant-invite).
  NOT_FOUND: 404,
  TENANCY_ENDED: 409,
  TENANT_HAS_ROLE: 409,
  NO_EMAIL: 422,
  TOO_SOON: 429,
};

function isExistingUser(error: AuthError): boolean {
  if (!error) return false;
  return (
    error.code === 'email_exists' ||
    error.code === 'user_already_exists' ||
    /already (been )?registered|already exists/i.test(error.message)
  );
}

export async function handleSendOwnerInvite(
  body: unknown,
  deps: InviteDeps,
): Promise<InviteResponse> {
  const flatId = (body as { flatId?: unknown } | null)?.flatId;
  if (typeof flatId !== 'string' || !UUID.test(flatId)) {
    return { status: 400, body: { error: 'BAD_REQUEST' } };
  }

  const { data, error } = await deps.prepareInvitation(flatId);
  if (error || !data) {
    const code = error?.message ?? 'NOT_ALLOWED';
    const status = DB_ERRORS[code];
    if (status) return { status, body: { error: code } };
    deps.log?.('preparing the invitation failed', error);
    return { status: 500, body: { error: 'ERROR' } };
  }

  const redirectTo = deps.appUrl;
  const invite = await deps.inviteNewUser(data.email, redirectTo, {
    flat_number: data.flat_number,
    apartment_name: data.apartment_name,
    block_name: data.block_name,
  });

  let sendError: AuthError = invite.error;
  if (isExistingUser(invite.error)) {
    sendError = (await deps.sendMagicLink(data.email, redirectTo)).error;
  }

  if (sendError) {
    // The invitation row is kept: it can be sent again, and the person can still join by signing in.
    deps.log?.('invitation email failed', sendError);
    return { status: 502, body: { error: 'EMAIL_FAILED' } };
  }

  return { status: 200, body: { status: 'invited', expiresAt: data.expires_at } };
}

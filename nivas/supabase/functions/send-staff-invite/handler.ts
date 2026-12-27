// Pure request logic for the send-staff-invite Edge Function (contracts/edge-functions.md).
// No Deno or Supabase imports here, so it can be unit-tested with injected fakes.

export type PreparedStaffInvitation = {
  invitation_id: string;
  email: string;
  expires_at: string;
  role: 'apartment_admin' | 'block_admin';
  apartment_name: string;
  block_name: string | null;
};

type DbError = { code?: string; message: string } | null;
type AuthError = { code?: string; status?: number; message: string } | null;

export type StaffInviteDeps = {
  /** Calls public.prepare_staff_invitation as the CALLER (rights checks apply). */
  prepareInvitation: (
    invitationId: string,
  ) => Promise<{ data: PreparedStaffInvitation | null; error: DbError }>;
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

export type StaffInviteResponse = { status: number; body: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DB_ERRORS: Record<string, number> = { NOT_ALLOWED: 403, TOO_SOON: 429 };

function isExistingUser(error: AuthError): boolean {
  if (!error) return false;
  return (
    error.code === 'email_exists' ||
    error.code === 'user_already_exists' ||
    /already (been )?registered|already exists/i.test(error.message)
  );
}

export async function handleSendStaffInvite(
  body: unknown,
  deps: StaffInviteDeps,
): Promise<StaffInviteResponse> {
  const invitationId = (body as { invitationId?: unknown } | null)?.invitationId;
  if (typeof invitationId !== 'string' || !UUID.test(invitationId)) {
    return { status: 400, body: { error: 'BAD_REQUEST' } };
  }

  const { data, error } = await deps.prepareInvitation(invitationId);
  if (error || !data) {
    const code = error?.message ?? 'NOT_ALLOWED';
    const status = DB_ERRORS[code];
    if (status) return { status, body: { error: code } };
    deps.log?.('prepare_staff_invitation failed', error);
    return { status: 500, body: { error: 'ERROR' } };
  }

  // The response is the same whether or not the email already has an account.
  const invite = await deps.inviteNewUser(data.email, deps.appUrl, {
    role: data.role,
    apartment_name: data.apartment_name,
    block_name: data.block_name ?? '',
  });
  let sendError: AuthError = invite.error;
  if (isExistingUser(invite.error)) {
    sendError = (await deps.sendMagicLink(data.email, deps.appUrl)).error;
  }

  if (sendError) {
    // The invitation row is kept; the person can still join by signing in with this email.
    deps.log?.('staff invitation email failed', sendError);
    return { status: 502, body: { error: 'EMAIL_FAILED' } };
  }
  return { status: 200, body: { status: 'invited', expiresAt: data.expires_at } };
}

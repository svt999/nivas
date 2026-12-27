# Contract: Edge Functions

## send-staff-invite

- **Called by**: the app after `assign_apartment_admin` or `assign_block_admin` creates an invitation.
- **Input**: `{ invitation_id }`. The caller's JWT is verified; the function confirms the caller may invite for that apartment.
- **Action**: sends the invitation email (magic link template) using the service-role key and free SMTP.
- **Output**: `{ ok: true }`, or `{ ok: false, code }` with a plain-language code. Never reveals whether the email already has an account.

## send-sms-hook (Supabase Auth Send SMS hook)

- **Called by**: Supabase Auth when a phone OTP is requested. Disabled unless phone auth is turned on.
- **Action**: calls `phone_signin_allowed(phone)`. If false, sends nothing and returns the generic failure. If true, forwards the OTP to the configured SMS provider.
- **Secrets**: provider keys and the hook secret live only in function environment variables.

## Revoking sessions on suspension

`set_apartment_status` is the source of truth. Data access stops at once through RLS. An optional follow-up call revokes refresh tokens for affected users; failure of that call does not weaken access control.

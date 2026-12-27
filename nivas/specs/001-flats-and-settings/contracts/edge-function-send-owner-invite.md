# Contract: Edge Function `send-owner-invite`

Runs on Supabase Edge Functions (free plan). Holds the service-role key server-side; the client never sees it. See research R9–R10.

## Request

`POST /functions/v1/send-owner-invite`
Headers: `Authorization: Bearer <user access token>` (sent automatically by `supabase.functions.invoke`).

```json
{ "flatId": "uuid" }
```

## Behaviour

1. Create a Supabase client **as the caller** (their JWT) and read the flat's `flat_admin_list` row. No row ⇒ `403 NOT_ALLOWED` (caller is not an admin of that block, or the flat is outside their apartment).
2. No email on the flat ⇒ `422 NO_EMAIL`.
3. Upsert the flat's pending invitation as the caller (RLS applies): `email`, `sent_at = now()`, `expires_at = now() + 7 days`. A pending invitation to a different email is cancelled first.
4. With the service-role client:
   - email not registered ⇒ `auth.admin.inviteUserByEmail(email, { redirectTo: APP_URL })`
   - email already registered ⇒ send a magic-link sign-in email to that address (`redirectTo: APP_URL`).
5. Rate guard: refuse a resend for the same flat within 60 seconds ⇒ `429 TOO_SOON`.

## Responses

| Status | Body | Meaning |
|---|---|---|
| 200 | `{ "status": "invited", "expiresAt": "ISO-8601" }` | email sent |
| 403 | `{ "error": "NOT_ALLOWED" }` | not an admin of this flat's block |
| 422 | `{ "error": "NO_EMAIL" }` | flat has no owner email |
| 429 | `{ "error": "TOO_SOON" }` | resent within 60 s |
| 502 | `{ "error": "EMAIL_FAILED" }` | SMTP provider error; invitation row kept, admin can resend |

## Email content (plain language)

Subject: "You're invited to {Apartment} – {Block} on Nivas". Body: flat number, "Open the app and sign in with this email address within 7 days", sign-in button, app link for Android/web.

# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Tenants and payers (feature 017)

Migrations 0065-0072 add rented flats:

- `tenancies`: one active tenant per flat, with name, optional email and mobile, and the payer
  setting: `tenant` (default, pays fixed maintenance plus water), `owner`, or `split`
  (tenant pays water, owner pays fixed maintenance).
- `tenant_invitations`: sent only when the tenant has an email; expires after 7 days.
- `bill_payers`: who paid each bill on its bill date, with the names kept after a tenancy ends.
- A tenant can never be admin or secretary of the block where they rent, or admin of its apartment.
- Change history shows people's names, and "Platform Admin" for the platform admin. It never
  shows an email.

Deploy the tenant invitation function with the others:

```sh
npx supabase functions deploy send-tenant-invite
```

It uses the same `APP_URL` secret and email template (`templates/invite.html`) as
`send-owner-invite`.

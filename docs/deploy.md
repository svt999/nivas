# Deploying Nivas (free plans)

This guide sets up the hosted version of Feature 2 (Flats and settings): a Supabase Free project for data, sign-in and the invite function, a free email provider for owner emails, and Cloudflare Pages (free) for the web app. Android and iOS builds come later from the same code.

You need a GitHub repository with this code, Node.js 22 or later, and accounts at Supabase, Cloudflare and Brevo (or Resend). Run every command from the project folder.

## 1. Create the Supabase project

1. In the Supabase dashboard, create a project on the **Free** plan. Pick the region closest to your residents (for India, Mumbai `ap-south-1`).
2. Note these values from **Project Settings → API**: the project URL (`https://<ref>.supabase.co`), the **anon** (public) key, and the **service_role** key. The service_role key is secret. It never goes into the app, the repository or Cloudflare.
3. Link the CLI and apply the database migrations:

   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```

   `db push` applies everything in `supabase/migrations/` in order. Do not run `supabase/seed.sql` on the hosted project, because it only contains test users.

## 2. Set up email (owner invitations and sign-in links)

Supabase's built-in mailer only delivers to your own team members and sends only a few emails an hour. Owners need a real email provider.

1. Create a free **Brevo** account (about 300 emails a day). Verify your sender address or domain, then create an SMTP key under **SMTP & API**. Resend's free tier also works if you prefer it.
2. In Supabase, open **Authentication → Emails → SMTP Settings** and turn on custom SMTP:

   | Field | Brevo value |
   |---|---|
   | Host | `smtp-relay.brevo.com` |
   | Port | `587` |
   | Username | your Brevo SMTP login |
   | Password | your Brevo SMTP key |
   | Sender email | the verified sender, e.g. `no-reply@yourdomain.in` |
   | Sender name | `Nivas` |

3. Raise **Authentication → Rate Limits → emails per hour** to 60 (the default is very low).
4. Under **Authentication → Emails → Templates**, paste in:
   - **Invite user**: the contents of `supabase/templates/invite.html`, with the subject `You're invited to Nivas`.
   - **Magic Link**: the contents of `supabase/templates/magic_link.html`, with the subject `Your Nivas sign-in link`.

   Alternatively, enable the commented `smtp` block in `supabase/config.jsonc`, put the values in environment variables, and run `npx supabase config push`.

## 3. Turn on sign-in methods and redirect URLs

1. In **Authentication → URL Configuration**:
   - set **Site URL** to your web address, e.g. `https://nivas.pages.dev`.
   - add these **Redirect URLs**: `https://nivas.pages.dev/**`, plus your own domain later. Keep `http://localhost:8081/**` for local testing.
2. **Email** provider: on, with magic link. Phone stays off until paid plans exist.
3. **Google** (optional):
   1. In the Google Cloud console, create an OAuth client of type **Web application**.
   2. Under authorised redirect URIs, add `https://<ref>.supabase.co/auth/v1/callback`.
   3. In Supabase, open **Authentication → Providers → Google**, paste the client ID and secret, and enable it.

## 4. Deploy the Edge Functions

```sh
npx supabase secrets set APP_URL=https://nivas.pages.dev
npx supabase functions deploy send-owner-invite
npx supabase functions deploy send-staff-invite
npx supabase functions deploy send-tenant-invite
npx supabase functions deploy platform-user-auth
```

`send-tenant-invite` emails a tenant when an admin or owner marks a flat as rented.

`platform-user-auth` handles the super admin's sign-in actions (deactivate, reactivate, change email, resend invite).

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions automatically, so you don't set them. `APP_URL` is where invitation emails send people.

## 5. Publish the web app on Cloudflare Pages

1. In Cloudflare, open **Workers & Pages → Create → Pages → Connect to Git** and pick this repository.
2. Build settings:

   | Setting | Value |
   |---|---|
   | Framework preset | None |
   | Build command | `npm run build:web` |
   | Build output directory | `dist` |
   | Environment variable `NODE_VERSION` | `22` |
   | Environment variable `EXPO_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | Environment variable `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the anon key |

3. Deploy. `public/_redirects` sends every path to `index.html`, so links like `/blocks/…/flats` open correctly. The build also writes `dist/sw.js`, which caches only the app shell, never data, so the site can be installed as an app.
4. If you add a custom domain, add it to the Supabase redirect URLs (step 3) and to `APP_URL` (step 4).

## 6. GitHub Actions

Add these repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Used by | Value |
|---|---|---|
| `SUPABASE_URL` | `keepalive.yml` | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | `keepalive.yml` | the anon key |

- `ci.yml` runs on every push. It starts a local Supabase in Docker on the runner, runs the database tests, then lint, typecheck, unit tests and a web build. It needs no secrets.
- `keepalive.yml` runs daily so the free project doesn't pause after a week without activity. You can also run it by hand from the Actions tab.

## 7. First data

Feature 1 (apartments and admins) isn't built yet. Until it is, the super admin creates the first apartment, its blocks and the apartment admin in the Supabase **SQL editor**, after that person has signed in once so their user exists:

```sql
with a as (insert into public.apartments (name, plan) values ('Green Park', 'free') returning id)
insert into public.blocks (apartment_id, name) select id, b from a, unnest(array['A', 'B']) b;

insert into public.memberships (user_id, apartment_id, role)
select u.id, a.id, 'apartment_admin'
from auth.users u, public.apartments a
where u.email = 'admin@example.org' and a.name = 'Green Park';
```

The apartment admin can then add flats and invite owners from the app.

## 8. Check the release

From a phone browser, go through the web release checks in `specs/001-flats-and-settings/quickstart.md`: sign in, add a flat, invite an owner and confirm they join, then install the app to the home screen.

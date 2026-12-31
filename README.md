# Nivas

Apartment maintenance app for Indian apartment societies. One Expo (React Native + TypeScript) codebase runs as an installable web app (PWA) first, with Android and iOS builds to follow. Supabase provides the database, sign-in and email functions. Everything runs on free plans.

## What is in the repository

| Path | Contents |
|---|---|
| `app/` | Expo Router screens |
| `src/` | Feature code, shared components, theme, helpers |
| `supabase/` | Migrations, Edge Functions, email templates, database tests, seed data |
| `__tests__/` | Jest and React Native Testing Library tests |
| `specs/` | Feature specs, plans and task lists (Spec Kit) |
| `docs/deploy.md` | Detailed hosted setup (Supabase, email, Cloudflare Pages) |

## Prerequisites

- Node.js 22 or later (with nvm: `nvm install 22 && nvm use 22`)
- Docker, running (needed for the local Supabase stack and database tests)
- Git

**On Windows, use WSL (Ubuntu).** Keep the project inside the Linux file system (for example `~/Workspace/nivas`, not `/mnt/c/...`) and run every command below from the Ubuntu terminal. Docker must be reachable from Ubuntu (Docker Desktop with WSL integration turned on, or Docker installed inside Ubuntu). Open the folder in VS Code with `code .` from Ubuntu (WSL extension).

The Supabase CLI comes with the project as a dev dependency, so run it as `npx supabase ...`. You don't need to install it globally.

## Run it locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start the local Supabase stack (the first run downloads Docker images). The local settings are in `supabase/config.jsonc`, so don't run `supabase init`:

   ```sh
   npx supabase start
   ```

   When it finishes, run `npx supabase status` and note the **API URL** and the **anon key** (newer CLI versions call it the **Publishable key**, `sb_publishable_...`; either works).

3. Create `.env.local` from the example and paste those two values:

   ```sh
   cp .env.example .env.local
   ```

   ```text
   EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key from supabase status>
   ```

   Only the public anon key belongs here. Never put the service-role key in the app or in any `EXPO_PUBLIC_*` variable.

4. Apply all migrations and the test data:

   ```sh
   npm run db:reset
   ```

   This must finish without errors. It runs every file in `supabase/migrations` in order, then `supabase/seed.sql`. Run it again after pulling new migrations.

   Optional: to send owner and staff invitations, or to use the super admin's user actions (deactivate, change email, resend invite) locally, serve the Edge Functions in a second terminal:

   ```sh
   npx supabase functions serve
   ```

5. Start the web app:

   ```sh
   npm run web
   ```

   Open http://localhost:8081. Sign in with a magic link for a seed user such as `aa.x@test.local`; read the email in the local mail catcher at http://localhost:54324. The seed users are listed at the top of `supabase/seed.sql`.

## Test

```sh
npm test                 # Jest unit and component tests
npm run db:test          # database (pgTAP) tests: RLS, calculations, access
npm run typecheck        # TypeScript
npm run lint             # ESLint
npx prettier --check .   # formatting (npm run format fixes it)
```

`npm run db:test` needs the local stack running (`npx supabase start`) and up to date (`npm run db:reset` after pulling new migrations).

## Build the web app

```sh
npm run build:web
```

This exports the site to `dist/` and writes the app-shell service worker (`dist/sw.js`) so the site can be installed.

## Deploy the web app (free)

You need a hosted Supabase project first. Do that once, then pick a static host.

### Step 1: Hosted Supabase (Free plan)

1. Create a project at https://supabase.com on the **Free** plan.
2. From **Project Settings → API**, note the project URL and the **anon** key. Keep the **service_role** key secret.
3. Link and apply the migrations:

   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```

   Do not run `seed.sql` on the hosted project; it only holds test users.
4. Set up email, sign-in redirect URLs, Google sign-in and the invite function by following [docs/deploy.md](docs/deploy.md), sections 2 to 4. Use your final web address as the Site URL and in the redirect URLs.

### Step 2a: Vercel (free Hobby plan)

Vercel's Hobby plan is free but limited to personal, non-commercial use. For a society that charges fees, use Cloudflare Pages (below).

1. Push this repository to GitHub.
2. At https://vercel.com, choose **Add New → Project** and import the repository.
3. Vercel reads [vercel.json](vercel.json). Confirm these settings:

   | Setting | Value |
   |---|---|
   | Framework preset | Other |
   | Build command | `npm run build:web` |
   | Output directory | `dist` |
   | Install command | `npm install` |

4. Add environment variables (all environments):

   | Name | Value |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the anon key |
   | `NODE_VERSION` | `22` |

5. Click **Deploy**. Your site is at `https://<project>.vercel.app`.
6. In Supabase, set **Authentication → URL Configuration**: Site URL to the Vercel address, and add `https://<project>.vercel.app/**` to Redirect URLs. Then set the function address and redeploy it:

   ```sh
   npx supabase secrets set APP_URL=https://<project>.vercel.app
   npx supabase functions deploy send-owner-invite
   npx supabase functions deploy send-staff-invite
   npx supabase functions deploy send-tenant-invite
   npx supabase functions deploy platform-user-auth
   ```

7. Every push to the main branch redeploys. Pull requests get preview URLs; add them to the Supabase redirect URLs if you want sign-in to work on previews.

### Step 2b: Cloudflare Pages (free, recommended for commercial use)

This is the project default. Follow section 5 of [docs/deploy.md](docs/deploy.md): connect the repository, set the build command `npm run build:web`, output directory `dist`, and the same environment variables as above. `public/_redirects` already handles the single-page fallback.

### Heroku

Heroku has had no free plan since November 2022, so it does not fit this project's free-only rule. The web export is a static site, and Heroku would need a paid dyno to serve it. Use Vercel or Cloudflare Pages instead. If you still want Heroku, serve `dist/` with a static buildpack on a paid dyno, using the same environment variables and Supabase redirect URL steps as above.

## GitHub Actions

- `ci.yml` runs on every push: database tests, lint, typecheck, unit tests and a web build. It needs no secrets.
- `keepalive.yml` pings the hosted Supabase project daily so the free database does not pause. Add repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions**.

## Free-plan limits to know

- Supabase Free pauses a project after a week of inactivity (the keepalive workflow prevents this) and allows about 500 MB of data.
- The built-in Supabase mailer is very limited; use the free Brevo or Resend SMTP setup in [docs/deploy.md](docs/deploy.md) so owner invitations are delivered.
- Phone OTP sign-in needs a paid SMS provider and is off by default.

## Troubleshooting

| Problem | Fix |
|---|---|
| `supabase start` fails | Start Docker Desktop and retry |
| `db reset` stops on a migration | Fix the cause in a **new** migration (existing migrations are never edited), then run `npm run db:reset` again |
| Blank page or "Invalid API key" | Check `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`; restart `npm run web` after changing `.env.local` |
| Magic link opens the wrong address | Fix the Site URL and Redirect URLs in Supabase, and `APP_URL` for the functions |
| Page not found on refresh at a deep link | Confirm the host rewrites every path to `index.html` (`vercel.json` or `public/_redirects`) |
| Database tests fail with connection refused | Run `npx supabase start` first |

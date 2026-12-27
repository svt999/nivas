# Quickstart run: Flats and settings

**Date**: 2026-12-24
**Environment**: Windows 11 developer machine. Docker, Deno and a phone or browser session were **not** available during implementation, so `supabase start`, `supabase test db`, the Edge Function server and the manual browser scenarios could not run here.

**Result**: The automated checks pass. The manual scenarios and the timing targets are still to be checked.

## Automated checks

| Check | How it was run | Result |
|---|---|---|
| Database tests (pgTAP), 12 files | `supabase/migrations/*` applied in order to PGlite 0.6 (Postgres 17 in WebAssembly) with Supabase's `auth` schema, roles and default grants stubbed, then every `supabase/tests/*.test.sql` file run with pgTAP 1.3.3. Run both with and without `seed.sql`. | **295 / 295 pass** |
| Jest unit and component tests, 14 suites | `npm test` | **155 / 155 pass** |
| Typecheck | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Formatting | `prettier --check` on app, src, tests, scripts, functions | clean |
| Web build | `npm run build:web` | `dist/` exported; `dist/sw.js` precaches 39 app-shell files (about 4 MB); no data is cached |

**Still to do in CI or on a machine with Docker**: `npx supabase start && npx supabase test db`. CI (`.github/workflows/ci.yml`) runs exactly this. PGlite is close to the real database, but these features were stubbed rather than real: `auth.users`, the `request.jwt.claims` mechanics, and Supabase's role setup.

## Manual scenarios (quickstart.md)

None of these were run in a browser. The table shows which automated test covers the server side of each one, so a failure in a manual run will most likely be in the UI or configuration.

| # | Manual result | Server side covered by | UI covered by |
|---|---|---|---|
| 1 | not run | `30_apartment_settings` (defaults) | `ApartmentSettings.test` (defaults, "Not set") |
| 2 | not run | `30_…` (non-overriding block follows) | `BlockSettings.test` ("From apartment") |
| 3 | not run | `40_block_settings` (override, other block unaffected) | `BlockSettings.test` |
| 4 | not run | `40_…` (override wins after apartment change) | n/a |
| 5 | not run | `40_…` (null removes override) | `BlockSettings.test` ("Use apartment value") |
| 6 | not run | `30_…`, `40_…` (INVALID_SETTING ranges) | `settings/schemas.test`, `ApartmentSettings.test` |
| 7 | not run | `11_flats_rpc` (trim, mobile normalisation, reading) | `FlatForm.test`, `flats/schemas.test` |
| 8 | not run | `11_…` (FLAT_NUMBER_EXISTS, case and spaces) | `errors.test` (message) |
| 9 | not run | `11_…` (READING_TOO_LARGE, 6 digits ok) | `FlatForm.test` |
| 10 | not run | `20_invitations` (prepare, TOO_SOON, NO_EMAIL); handler tests (email sent, 502 keeps row) | `InviteButton.test` |
| 11 | not run (needs Inbucket) | `20_…` (claim, owner reads flats, cannot read contacts) | `FlatList.test` (owner view) |
| 12 | not run | `20_…` (one email joins two apartments) | `buildScopeOptions.test`, ScopeSwitcher (no test) |
| 13, 13a | not run | `20_…` (email change, mobile change, name-only, empty→value) | `InviteButton.test` (warning only when needed) |
| 14 | not run | `10_flats_rls` (other block reads 0) | `FlatList.test` ("No access") |
| 15 | not run | `11_…` (31st flat → FREE_PLAN_FLAT_LIMIT) | `errors.test` |
| 16 | not run | `11_…` (deactivate, delete, FLAT_HAS_HISTORY) | none |
| 17 | not run | `70_audit_history` (who, old → new, admins only) | `AuditHistory.test` |
| 18 | not run | `60_block_admin_handover` | `BlockAdminAction.test` |
| 19 | not run | `60_…` (NOT_A_JOINED_OWNER) | `BlockAdminAction.test` (message) |
| 20 | not run | `60_…` (replaced admin loses both roles; next owner becomes admin) | `BlockAdminAction.test` (extra warning) |

## Web release check

| Check | Result |
|---|---|
| `npm run build:web` produces `dist/` with `manifest.json`, icons, `_redirects`, `sw.js` | **pass** |
| Installable from a phone ("Add to Home Screen"), opens full-screen | not run |
| Deployed to Cloudflare Pages | not run. See `docs/deploy.md` |

## Timing targets

None measured; each needs a browser with throttling against a running backend.

| Target | Result |
|---|---|
| SC-001: add one flat in under 1 minute | not measured (the flow is 3 steps: Add flat → fill → Save) |
| SC-002: invite to joined in under 3 minutes, 3 steps or fewer | not measured (admin: open flat → Invite; owner: open email → sign in) |
| Lists load in under 2 s, saves finish in under 1 s on "Fast 4G" | not measured |

## Notes for the person running this next

- `supabase/config.jsonc` points auth email templates to `supabase/templates/*.html`; both files exist.
- Run the Edge Function with `--env-file supabase/functions/.env` and build the web app with `npm run build:web` (quickstart.md is updated).

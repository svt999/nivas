# Quickstart: Validate Flats and Settings

How to prove this feature works end to end. Details live in [data-model.md](./data-model.md) and [contracts/](./contracts/).

## Prerequisites

- Node.js LTS, npm
- Docker Desktop running (for the local Supabase stack)
- Supabase CLI (`npx supabase --version`)
- Copy `.env.example` to `.env.local` and fill `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `supabase status`

## Setup

```bash
npm install
npx supabase start          # local Postgres, Auth, Storage, Inbucket mail catcher
npx supabase db reset       # applies migrations + seed.sql
npx supabase functions serve send-owner-invite --env-file supabase/functions/.env
npx expo start --web
```

Seed (`supabase/seed.sql`) creates: Apartment X (free plan) with blocks A and B, Apartment Y with block Main; users `aa.x@test.local` (apartment admin X), `ba.a@test.local` (block admin A), `ba.b@test.local` (block admin B), `aa.y@test.local`, `super@test.local`. Sign in with magic links read from Inbucket at `http://localhost:54324`.

## Automated checks

```bash
npx supabase test db        # pgTAP: RLS access matrix, constraints, triggers, RPCs
npm test                    # Jest: schemas, formatters, error mapping, components
```

Expected: all pass. The pgTAP suite must include every ❌ in [access-matrix.md](./contracts/access-matrix.md).

## Manual scenarios (web, mobile-size browser window)

| # | Steps | Expected |
|---|---|---|
| 1 | As `aa.x`, open Apartment settings | ₹1,000 · 10 KL · rate "Not set" · 5 digits · day 1 |
| 2 | Set tanker rate ₹1,400, fixed ₹1,200; open Block A and B settings | Both show ₹1,200 "From apartment" and ₹1,400 |
| 3 | As `ba.a`, override Block A fixed maintenance to ₹1,500 | A shows ₹1,500 "Overridden"; B still ₹1,200 |
| 4 | As `aa.x`, change apartment fixed to ₹1,100 | A ₹1,500, B ₹1,100 |
| 5 | As `ba.a`, "Use apartment value" on fixed maintenance | A shows ₹1,100 "From apartment" |
| 6 | Enter billing day 31, meter digits 12, capacity 0 | Each blocked with a range message |
| 7 | As `ba.a`, add flat A-101, owner Ravi, `owner1@test.local`, `98765 43210`, digits 5 (pre-filled), reading `01234` | Saved; list shows A-101 · Ravi · Not invited; mobile stored as `+919876543210`; reading shows `01234` |
| 8 | Add flat ` a-101 ` | "Flat a-101 already exists in this block." |
| 9 | Add flat A-102 with reading 123456 and 5 digits | "A 5-digit meter reads at most 99999." Change digits to 6 → saves |
| 10 | On A-101 tap Invite | Email appears in Inbucket; status "Invited" |
| 11 | Open the link and sign in as `owner1@test.local`; reload | Lands in Block A as owner; A-101 status (as admin) "Joined"; owner sees flat list with no emails/phones and no edit buttons |
| 12 | Invite `owner1` to a flat in Apartment Y (as `aa.y`); owner signs in again | Owner can switch between both flats |
| 13 | As `ba.a`, change A-101's email to `owner2@test.local` (confirm warning) | `owner1` loses access to A-101 on next refresh; status "Not invited" |
| 13a | Re-invite `owner2`, sign in, then as `ba.a` change only A-101's owner name; then change its mobile (confirm warning) | Name change: `owner2` keeps access. Mobile change: `owner2` loses access; status "Not invited" |
| 14 | As `ba.b`, open Block A URL directly | No data; "You don't have permission" |
| 15 | Add flats until Apartment X has 30, then add one more | Free-plan message explaining what paid adds |
| 16 | Deactivate A-102, then Delete A-102 | Deactivate works; delete works (no history) |
| 17 | Open audit history for A-101 | Each change listed with who, when, old → new |
| 18 | Give `ba.a` an owner membership of A-103 (seed); invite and join an owner for A-104; as `aa.x` tap "Make block admin" on A-104 | A-104's owner is block admin; `ba.a` sees Block A view-only as owner of A-103 |
| 19 | As the new admin, try to make an un-joined flat's owner admin | "Only an owner of this block who has joined the app can become block admin." |
| 20 | As `aa.x`, change A-104's owner mobile (warning names the block admin); invite the new owner and sign in | Old admin loses access; block has no block admin until the new owner joins, then the new owner is block admin |

## Web release check

```bash
npm run build:web           # expo export -p web + service worker (scripts/generate-sw.js)
npx serve dist              # open on a phone on the same network
```

Expected: installable ("Add to Home Screen"), opens full-screen, all scenarios above work in a mobile browser. Deploy `dist/` to Cloudflare Pages; set the Pages URL in Supabase Auth redirect URLs and as `APP_URL` for the Edge Function.

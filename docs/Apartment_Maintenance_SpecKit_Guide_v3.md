# Apartment Maintenance App - Requirements, Tech Stack and Spec Kit Prompts (No-Cost Build) - v3

> v3 change: tanker deliveries are now recorded **date-wise**, each with its own rate and capacity. The month's cost per KL and average tanker rate are calculated from all entries.

## 1. Requirements (concise)

| Area | Requirement |
|---|---|
| Structure | Platform (super admin) > Apartment > Block > Flat. An apartment without blocks gets one default block called "Main". |
| Roles | Super admin, apartment admin, block admin, owner. Only admins change data; owners only view. |
| Isolation | Users see only the apartments/blocks they belong to. Enforced in the database (Row-Level Security). |
| Billing cycle | Bills are generated on the 1st for the previous month (November is billed on 1 December). |
| Meter | Reads in litres, 5 digits (max 99999), then rolls over to 00000. Digit count is a per-flat setting. |
| Usage | Litres used = current - previous. If current < previous: rollover (100000 - previous + current) or meter replaced. |
| Tankers | Admin records each delivery by date: date, number of tankers, rate per tanker, capacity in KL, vendor, note. Rates and capacities can differ by entry. Editable until the month is closed; every change is logged. |
| Water rate | Cost per KL = total tanker cost for the month / total KL delivered (all date-wise entries). Same rate: 23 x Rs 1400 = Rs 32,200 / 230 KL = Rs 140 per KL. Mixed rates: 15 x Rs 1400 + 8 x Rs 1200 = Rs 30,600 / 230 KL = Rs 133.04 per KL. Never average the rates directly. |
| Avg tanker rate | Total tanker cost / total tankers (Rs 30,600 / 23 = Rs 1,330.43). Shown for information. |
| Monthly bill | Fixed Rs 1,000 + water charge. Water charge = litres used x total tanker cost / total litres delivered, rounded to the nearest rupee only at the end. 15,000 L: Rs 2,100 (same rate) or Rs 1,996 (mixed rates). |
| Expenses | Common electricity, watchman salary, mops, phenyl, repairs, other, with an optional receipt photo. |
| AMC | Lift and generator contracts, paid in full when due; reminder 30 days before the end date. |
| Balance | Closing = opening + collected - spent; carries forward. Closed months are locked; fixes go in as adjustments. |
| Owner view | All flats' bills in their own block (usage, water charge, Rs 1,000, total), block totals, date-wise tanker entries, expenses, AMC, balance. No phone numbers or emails. |
| Payments | The association's UPI ID, QR code and bank details are shown on the bill. A "Pay via UPI" button fills in the amount. Owner taps "I have paid" + enters the UPI reference; the admin verifies and marks the flat as paid. |
| Safety | Payment-detail changes are logged and all owners are notified. Every admin change is audited. |
| Super admin | Manages apartments and sees only counts. Sees financial data only with time-limited, logged support access. |
| Free vs paid | Free: 1 block, up to 30 flats, email/Google sign-in. Paid: multiple blocks, phone OTP, reminders, PDF, Excel export. |

Defaults (change if needed): owners see only their own payment status; blocks share no costs; the common electricity bill is paid from the fund.

---

## 2. Tech stack

### 2.1 Clearing up the options

| Option | Fact |
|---|---|
| Material UI (MUI) | Works only in React for the **web**. It does **not** work in React Native. The React Native equivalent is **React Native Paper** (Material Design 3). |
| Tailwind CSS | Also web-only. The React Native equivalent is **NativeWind**. |
| Docker | Mobile apps are not deployed in Docker. Docker is used for **local development** (Supabase runs locally in Docker) and only for production if you self-host on a server, which costs money. |
| Flutter | Fully suitable. Material Design is built in, and one codebase covers Android, iOS and web. |

### 2.2 Recommendation

| | Recommended: React Native + Expo + React Native Paper | Alternative: Flutter | Alternative: React Native + NativeWind |
|---|---|---|---|
| Why choose it | You already know React; TypeScript front to back | Material built in; smooth UI | You prefer Tailwind-style classes |
| Trade-off | Paper has fewer ready components than web MUI | New language (Dart); heavier web build | An extra styling layer; fewer ready-made components |
| Cost | Free | Free | Free |

### 2.3 Final stack (recommended)

| Layer | Choice | Cost |
|---|---|---|
| App | React Native + Expo + TypeScript (Android, iOS, web) | Free |
| UI | React Native Paper (Material Design 3), light and dark theme | Free |
| Navigation and data | Expo Router, TanStack Query, React Hook Form + Zod | Free |
| Backend | Supabase: PostgreSQL, Auth, Storage, Row-Level Security, SQL functions | Free plan |
| Sign-in | Email magic link + Google (phone OTP only for paid apartments; SMS costs money) | Free |
| Notifications | Expo push notifications | Free |
| PDF and UPI | Generated PDF statement; UPI link opened via Expo Linking | Free |
| Local development | Supabase CLI (full backend locally in Docker) | Free |
| Builds | Expo EAS free plan (15 Android + 15 iOS builds a month) | Free |
| Web app hosting | Expo web export on free static hosting | Free |
| Code and CI | GitHub + GitHub Actions (tests, daily keep-alive ping) | Free |

### 2.4 Zero-cost distribution

| Users | How they get the app | Cost |
|---|---|---|
| Android | APK shared directly (Play Store later: US$25 one-time) | Rs 0 |
| iPhone | Installable web app (Safari > Add to Home Screen); App Store later (US$99 per year) | Rs 0 |

Supabase Free: 2 projects, 500 MB database, 1 GB storage; pauses after about a week of low activity (data is kept). Use a daily ping and compress photos.

---

## 3. Spec Kit prompts (run in this order)

For each feature: specify > clarify > plan > tasks > analyze > implement > test, then move to the next feature.

### 3.1 Constitution

```text
/speckit.constitution This is a mobile app that many apartment societies use to manage monthly maintenance. It runs on Android, iOS and as an installable web app from one codebase, and it must be possible to run it at zero cost using free plans. Keep it simple for non-technical owners: large buttons, readable text, few steps per task.

A super admin manages the platform. Each apartment has one or more blocks; an apartment without separate blocks gets one default block called Main. Each block is managed separately with its own flats, readings, tankers, expenses, AMC, payments and balance. Roles are super admin, apartment admin, block admin and owner. Only admins add or change data; owners can only view.

A user can see data only for the apartments and blocks they belong to, and this must be enforced in the database, not only in the screens. Owners can see every flat's bill in their own block, but never other owners' phone numbers or emails. The super admin cannot see an apartment's financial data unless the apartment admin grants time-limited support access, and every such access is logged.

All money calculations happen on the server, never on the phone. Rates and averages are always calculated from totals, never by averaging individual rates, and amounts are rounded only at the final step. Once a month is closed it cannot be edited; corrections are made as adjustment entries. Every admin change is recorded with who made it and when. Amounts are in Indian rupees. Water meters show litres and readings are stored exactly as read; bills are calculated in kilolitres (1 KL = 1000 litres).

Every feature must include tests, including tests proving that users cannot read or change data outside their apartment and block.
```

### 3.2 Feature 1 - Apartments, blocks, roles and sign-in

```text
/speckit.specify The super admin can add an apartment with name and address, assign an apartment admin, and suspend or reactivate an apartment. A suspended apartment's users cannot sign in, but its data is kept. The super admin sees only counts of apartments, blocks, flats and active users. The apartment admin can create blocks and assign block admins. If no blocks are created, the apartment uses one default block called Main. Users sign in with an email magic link or Google sign-in; phone number with OTP is available only for paid apartments. A user who belongs to more than one apartment or block can switch between them. The apartment admin can grant the super admin support access for a set number of hours; this access is logged and ends automatically.
```

### 3.3 Feature 2 - Flats and settings

```text
/speckit.specify Everything in this feature belongs to the selected apartment and block. The block admin adds flats with flat number, owner name, email and mobile number, and invites the owner to the app. The apartment admin sets default settings: fixed monthly maintenance (default 1000 rupees), default tanker capacity in KL (default 10), default tanker rate, meter digits (default 5) and billing day (default 1st of the month). A block can override these settings. Each flat's meter has its own digit count and starting reading.
```

### 3.4 Feature 3 - Tanker deliveries (date-wise)

Build this before bills, because bills depend on it.

```text
/speckit.specify Everything in this feature belongs to the selected block, and only that block's admin can change it. The admin records each tanker delivery on the date it arrives, with date, number of tankers, rate per tanker, capacity in KL, vendor and an optional note. Rate and capacity are pre-filled from the block's defaults or the last entry, and the admin can change them for each entry, for example when a cheaper tanker is bought from another vendor or a smaller tanker is used. The date must fall within the selected month. The admin can add, edit or delete entries until the month is closed, and every change is logged with the old and new values. The app shows a date-wise list and a running month summary: total tankers, total cost, total KL delivered, average rate per tanker calculated as total cost divided by total tankers, and cost per KL calculated as total cost divided by total KL. For example, 15 tankers at 1400 rupees and 8 tankers at 1200 rupees, all 10 KL, give 23 tankers, 30600 rupees, 230 KL, an average of about 1330 rupees per tanker and about 133.04 rupees per KL. The app must not calculate the average by averaging the rates.
```

### 3.5 Feature 4 - Meter readings and monthly bills

```text
/speckit.specify Everything in this feature belongs to the selected block, and only that block's admin can change it. Bills are generated at the start of each month for the previous month; for example, on 1 December the admin enters November's readings and generates November's bills. The admin sees one list of all flats with the previous reading filled in and types the current reading for each. Litres used is current minus previous. If the current reading is lower, the admin must choose whether the meter rolled over or was replaced. If it rolled over, litres used is 100000 minus previous plus current; for example, previous 92500 and current 07500 gives 15000 litres. If it was replaced, the admin enters the new starting reading and a note. Warn the admin if usage is more than double the flat's usual usage or close to zero, but allow saving after confirmation. The admin can attach a meter photo. The water rate uses all date-wise tanker entries for that month: cost per KL is total tanker cost divided by total KL delivered. A flat's water charge is litres used multiplied by total tanker cost divided by total litres delivered, rounded to the nearest rupee only at the end. For example, with all 23 tankers at 1400 rupees and 10 KL, a flat using 15000 litres pays 2100 rupees for water; with 15 tankers at 1400 and 8 at 1200, it pays 1996 rupees. Each bill is the fixed maintenance plus the water charge. If tanker entries change before the month is closed, the admin can regenerate the bills, and the app shows which bills changed.
```

### 3.6 Feature 5 - Expenses and AMC

```text
/speckit.specify Everything in this feature belongs to the selected block, and only that block's admin can change it. The admin records expenses with a category (common electricity, watchman salary, mops, phenyl, repairs, other), amount, date, note and an optional receipt photo. The admin records yearly maintenance contracts for the lift and generator with vendor, start date, end date and amount, and marks them as paid; a paid AMC counts as an expense in that month. The app reminds the admin 30 days before a contract ends.
```

### 3.7 Feature 6 - Payment details and payments

```text
/speckit.specify Everything in this feature belongs to the selected block. The block admin saves the association's payment details: account name, bank name, account number, IFSC, UPI ID and a UPI QR code image. Every owner sees these on their bill. A Pay via UPI button opens the owner's UPI app with the bill amount and a note containing flat number and month already filled in. After paying, the owner taps I have paid, enters the UPI transaction reference and can attach a screenshot. The admin reviews these against the bank statement and marks the flat as paid or rejects it with a reason. The admin can also record cash payments directly. Only admins can change payment details; every change is logged and all owners in the block are notified.
```

### 3.8 Feature 7 - Balance, month close and admin dashboard

```text
/speckit.specify Everything in this feature belongs to the selected block. The admin dashboard shows, for each month: total billed, total collected, pending amount with the list of unpaid flats, total spent by category including tankers, number of tankers, average rate per tanker, cost per KL, opening balance, closing balance, and the difference between water delivered by tankers and total water used by all flats. Closing balance is opening plus collected minus spent, and becomes the next month's opening balance. The admin can close a month after review; a closed month cannot be edited, and corrections are made as adjustment entries in an open month. The admin can see a month-by-month report of collections and tanker rates and export it to Excel.
```

### 3.9 Feature 8 - Owner view and statement

```text
/speckit.specify Everything in this feature belongs to the owner's selected block and is read-only. The owner home screen shows their current bill, due amount, payment status and the Pay via UPI button. Owners can see, for each month, every flat's bill with flat number, usage in litres and KL, water charge, fixed maintenance and total, without phone numbers or emails. Owners can see the block's total collected, total spent, date-wise tanker entries with rates, number of tankers, average rate per tanker, cost per KL, list of expenses, AMC status and remaining balance. Owners see their own payment history and can download the monthly statement as a PDF to share.
```

### 3.10 Feature 9 - Notifications and free/paid plans

```text
/speckit.specify Owners get notifications when a bill is generated, when their payment is marked paid or rejected, and when payment details change. Admins get notifications when an owner submits a payment and when an AMC is due within 30 days. Each apartment has a plan, free or paid, set by the super admin. Free apartments get one block, up to 30 flats, and email or Google sign-in. Paid apartments also get multiple blocks, phone OTP sign-in, payment reminders, PDF statements and Excel export. When a free apartment reaches a limit, the app explains what the paid plan adds instead of failing.
```

---

## 4. Clarify (after each specify)

```text
/speckit.clarify
```

Compare the answers with Section 1 and reject anything that contradicts it.

## 5. Plan (reuse for every feature)

### 5.1 Recommended - React Native

```text
/speckit.plan Build one React Native app with Expo and TypeScript for Android, iOS and web. Use Expo Router for navigation, React Native Paper with Material Design 3 for the UI with one primary colour, large tap targets and light and dark themes, TanStack Query for server data, and React Hook Form with Zod for forms. Use Supabase as the backend: PostgreSQL for data, Supabase Auth for email magic link and Google sign-in (phone OTP behind a paid-plan setting), and Supabase Storage for photos. Add apartment ID and block ID to every table holding apartment data. Use a membership table linking users to an apartment and optionally a block with a role of apartment admin, block admin or owner; keep the super admin role at platform level. Write Row-Level Security policies so users read only rows for their memberships, only admins write, and the super admin reads financial data only while a support access record is active. Store each tanker delivery as its own row with date, count, rate and capacity. Do tanker totals, average rate, cost per KL, bill, rollover and balance calculations in PostgreSQL functions using totals, and round only at the end. Store meter readings as whole litres and money in paise as whole numbers. Open the UPI payment link with Expo Linking, generate PDF statements on the device, use Expo push notifications, and compress photos before upload. Use the Supabase CLI with Docker for local development and keep all database changes as migration files. Use only free plans: Supabase Free, Expo EAS free builds, free static hosting for the web app, and GitHub Actions for tests and a daily ping so the free database does not pause. Write unit tests for calculations, component tests for key screens, and database tests proving that cross-apartment and cross-block access is blocked. Release on the web first: build with Expo so the same code runs as an installable web app (PWA), deploy the web export to Cloudflare Pages on the free plan, and design every screen to work well in a mobile browser. Android and iOS builds come later from the same codebase, so avoid features that work only on native
```

### 5.2 Alternative - Flutter

```text
/speckit.plan Build one Flutter app in Dart for Android, iOS and web, using Material 3 with one primary colour, large tap targets and light and dark themes, Riverpod for state and go_router for navigation. Use Supabase through supabase_flutter: PostgreSQL for data, Supabase Auth for email magic link and Google sign-in (phone OTP behind a paid-plan setting), and Supabase Storage for photos. Add apartment ID and block ID to every table holding apartment data. Use a membership table linking users to an apartment and optionally a block with a role of apartment admin, block admin or owner; keep the super admin role at platform level. Write Row-Level Security policies so users read only rows for their memberships, only admins write, and the super admin reads financial data only while a support access record is active. Store each tanker delivery as its own row with date, count, rate and capacity. Do tanker totals, average rate, cost per KL, bill, rollover and balance calculations in PostgreSQL functions using totals, and round only at the end. Store meter readings as whole litres and money in paise as whole numbers. Use url_launcher for the UPI link, the pdf and printing packages for statements, Firebase Cloud Messaging for notifications, and compress photos before upload. Use the Supabase CLI with Docker for local development and keep all database changes as migration files. Use only free plans, with GitHub Actions for tests and a daily ping so the free database does not pause. Write unit tests for calculations, widget tests for key screens, and database tests proving that cross-apartment and cross-block access is blocked.
```

## 6. Tasks, analyze, implement

```text
/speckit.tasks
/speckit.analyze
/speckit.implement
```

## 7. Must-pass checks

| Test | Expected |
|---|---|
| 23 tankers x Rs 1400, 10 KL each; flat uses 15000 L | Rs 140 per KL; water Rs 2,100; bill Rs 3,100 |
| 15 x Rs 1400 + 8 x Rs 1200 (10 KL each), entered on different dates; flat uses 15000 L | Total Rs 30,600; 230 KL; avg Rs 1,330.43 per tanker; Rs 133.04 per KL; water Rs 1,996; bill Rs 2,996 |
| Tanker entries with different capacities (e.g., one 5 KL tanker) | Total KL uses each entry's own capacity |
| Tanker entry dated outside the selected month | Save blocked |
| Tanker entry edited after month close | Blocked |
| Tanker rate edited before close | Logged with old/new values; bills can be regenerated and changed bills are listed |
| Previous 92500, current 07500, rollover | 15000 L |
| Lower reading with no option chosen | Save blocked |
| Owner edits any bill, reading, tanker or expense | Blocked |
| Owner sees other owners' phone/email | Not shown |
| Block A user reads Block B | Blocked |
| Apartment X admin reads Apartment Y | Blocked |
| Super admin reads bills without / with / after support access | Blocked / allowed and logged / blocked |
| Edit a closed month | Blocked |
| Payment details changed | Logged, all owners notified |

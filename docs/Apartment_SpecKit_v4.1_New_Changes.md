# Apartment Maintenance App – Spec Kit v4.1 (New Changes Only)

This file contains only the changes added after v3. v4.1 adds the database constraint rule to the constitution, the plan prompt, Spec 1 and the tests.
For each spec: `/speckit.specify` > `/speckit.clarify` > `/speckit.plan` (Step 2) > `/speckit.tasks` > `/speckit.analyze` > `/speckit.implement` > test > merge to main.

Before you start: add `docs/ui/hybrid-prototype.html` to the repo and commit it to main.

| Step | Item |
|---|---|
| 1 | Constitution amendment |
| 2 | Plan prompt (reuse for every spec) |
| 3 | Spec 1 – Setup values, carry-forward, date pickers, rounding, constraint cleanup |
| 4 | Spec 2 – Platform admin console |
| 5 | Spec 3 – Admin role transfer |
| 6 | Spec 4 – Secretary access |
| 7 | Spec 5 – UI refresh (hybrid style) |
| 8 | Spec 6 – Payment options: mobile number and copy buttons |
| 9 | Spec 7 – Maintenance register and downloads |
| 10 | Spec 8 – Notification and plan updates |
| 11 | Spec 9 – Mobile release (later) |

---

## Step 1 – Constitution amendment
```text
/speckit.constitution Amend the constitution with these rules.
Roles: one person can hold several roles, for example flat owner and admin. Each block and apartment has one primary admin. The admin role changes only through an accepted transfer request or a platform admin reassignment; after transfer the previous admin keeps only the owner role and the new admin holds owner and admin roles. A block admin can appoint one secretary with selected permissions; a secretary can never change payment options, close a month, or change roles, settings or locked values.
Super admin: has full control and can view and manage all apartments, blocks, flats, users and financial data. Remove the support access feature.
Audit: log every super admin view and change, role change, transfer and secretary action with who, what, when and old and new values.
Carry-forward: the current meter reading becomes next month's read-only previous reading; the closing balance becomes next month's read-only opening balance. Starting readings and the starting opening balance are entered once at setup and locked after the first bill. Corrections only through meter replaced or an audited adjustment.
Calculations: use exact decimals (PostgreSQL numeric), never floating point. Store money in paise. Round only the final amount charged to a flat, always up to the next rupee (1.20 becomes 2; 1.67 becomes 2). Rates and averages on screen are display-only with 2 decimals.
Database constraints: use char_length() in CHECK constraints for all length limits. Regular expressions in CHECK constraints and validation functions are only for format validation and must never use repetition counts above 255, because PostgreSQL rejects them. For example, check a UPI ID with char_length(upi_id) between 3 and 256 plus a format pattern using + or *, not {2,256}. Existing migrations are never edited; fixes go in a new migration.
UI: all screens follow docs/ui/hybrid-prototype.html with one shared theme and shared components. Every date field uses a calendar picker (DD MMM YYYY, valid dates only). Every UPI ID, payment mobile number and account number has a copy button. Text at least 16 px, tap targets at least 48 px.
Transparency: every owner can view and download the maintenance register for all flats in their block, without other owners' phone numbers, emails or payment status.
All permissions are enforced in the database.
```

---

## Step 2 – Plan prompt (use for every spec below)
```text
/speckit.plan Read docs/ui/hybrid-prototype.html before planning and follow its layout, colours and sizes. Use the existing stack: React Native, Expo, TypeScript, Expo Router, React Native Paper, TanStack Query, React Hook Form with Zod, and Supabase (PostgreSQL, Auth, Storage, Row-Level Security). Add react-native-paper-dates for calendar pickers and Expo Clipboard for copy buttons. Support multiple roles per user in the membership table, and add tables for secretary permissions with an optional end date, admin transfer requests with status and expiry time, and a platform audit log. The super admin has full read and write access with every action logged. Do all money and water calculations in PostgreSQL functions using numeric, store money in paise, and round only the final bill up with ceiling. Lock starting readings and the starting opening balance after the first bill. Generate PDF, CSV and Excel (.xlsx) downloads. Keep every database change as a new migration file and never edit existing migrations. In CHECK constraints and validation functions, enforce length limits with char_length() and use regular expressions only for format, never with repetition counts above 255; keep Zod validation on the app side consistent with the database rules. Use one shared theme file and reusable components (AppTopBar, SummaryCard, QuickActionTiles, DetailCard with IconRow, StatusChip, PrimaryButton, OutlinedButton, BottomNav, DateField, CopyField); screens must not hard-code colours, spacing or font sizes. Navy top bar #0B1F44, primary blue #0B5CFF, background #F2F5FB, 16 px card corners, 12 px button corners, 48 px tap targets, light and dark themes, Indian number format, phone-first and centred on web. Keep the web-first PWA on Cloudflare Pages and free plans only. Add unit tests for calculations, component tests for new screens, and database tests for every permission rule and constraint. All existing tests must still pass, and supabase db reset must run all migrations without errors.
```

---

## Step 3 – Spec 1: Setup values, carry-forward, date pickers, rounding, constraint cleanup
```text
/speckit.specify Update existing features without changing other business rules. During block setup the admin enters each flat's starting meter reading and the block's starting opening balance once; both are locked after the first bill. Each month the previous reading comes from last month's current reading and is read-only; the admin enters only the current reading, and a replaced meter uses the meter-replaced option. Each month's opening balance is last month's closing balance and is read-only; differences are fixed with an audited adjustment. Every date field (tanker, expense, AMC, payment) uses a calendar picker showing DD MMM YYYY, limited to the selected month where relevant. All calculations use exact decimals with money in paise; the water charge is litres used x total tanker cost / total litres delivered, and the final bill is rounded up to the next rupee (2100.20 becomes 2101; 1995.65 becomes 1996). Review all existing database CHECK constraints and validation functions, including the UPI ID checks; in a new migration, replace any length limit written as a regex repetition with char_length() and keep regex only for format with no repetition count above 255. Update tests and add tests for locked values, carry-forward, rounding up and the corrected constraints.
```

## Step 4 – Spec 2: Platform admin console
```text
/speckit.specify The super admin sees all apartments with blocks, flats, user count, plan and status, and can open any apartment to see its blocks, flats and users with name, email, mobile, roles, flat and last sign-in. The super admin can add, edit and deactivate users, change roles, move users between flats or blocks, resend invites and reassign an admin directly. The super admin can view all financial data and switch into an apartment to act as its admin, with a banner "Acting as platform admin" and an exit button. An audit log screen lists every super admin view and change with date, time, apartment, action and old and new values, filterable by apartment and date. Remove the support access feature. Apartment admins and owners still cannot see other apartments.
```

## Step 5 – Spec 3: Admin role transfer
```text
/speckit.specify A flat owner can also be the block or apartment admin and switches between owner and admin screens from home. The admin can transfer the admin role to another active member of the same block or apartment; only one request can be pending at a time. The member can accept or decline within 7 days. While pending, both see a banner every time they open the app showing who it is from or to and the time left, for example "Expires in 3 days 4 hours"; the member's banner has Accept and Decline, the admin's has Cancel. Both get a reminder one day before expiry. If it expires or is declined, the admin stays the same, both are notified, and the admin can Resend a new 7-day request to the same or another member. On acceptance the new member becomes admin and keeps the owner role, and the previous admin keeps only the owner role; an existing secretary stays until the new admin changes it. All owners are notified of the new admin. The platform admin can also reassign the admin directly. Every request, reminder, acceptance, decline, expiry, cancellation, resend and reassignment is logged.
```

## Step 6 – Spec 4: Secretary access
```text
/speckit.specify The block admin can appoint one block member as secretary and choose permissions: enter meter readings (selected by default), add tanker entries, add expenses, verify payments and generate bills. The admin can set an optional end date, change permissions or remove the secretary at any time. The secretary sees only the admin screens they are allowed, plus their owner screens, and a banner with the access end date if set. A secretary can never change payment options, close a month, or change roles, settings or locked values. Every secretary entry shows "Entered by" with their name, the admin is notified of each change, access ends automatically on the end date, and all secretary actions appear in the audit log.
```

## Step 7 – Spec 5: UI refresh (hybrid style)
```text
/speckit.specify Restyle every existing screen to match docs/ui/hybrid-prototype.html without changing business rules, calculations, data or permissions. Create one shared theme and reusable components: top bar with apartment, block, flat and month; blue summary card; four quick-action tiles (owners: Pay, Bills, Water, Expenses; admins: Readings, Tankers, Expense, Verify); white detail cards with an icon beside each line; status chips (green paid, red pending, amber warning); primary and outlined buttons; date field with calendar icon; copy field; and bottom navigation (owners: Home, Bills, Block, Profile; admins: Home, Flats, Reports, Settings). Add a greeting on home. Support light and dark themes, Indian number format, and 360–400 px phone screens, centred on web. All existing tests must still pass.
```

## Step 8 – Spec 6: Payment options – mobile number and copy buttons
```text
/speckit.specify Update the existing payments feature. The admin can add a payment mobile number for paying by phone number on UPI apps, alongside the existing UPI ID, bank details and QR code. Validate the mobile number as exactly 10 digits using char_length() for length and a simple digits-only format check. On the owner's bill, show a copy button next to the UPI ID, payment mobile number and account number that copies the value and shows "Copied". When submitting "I have paid", the owner picks the payment date from a calendar. A secretary with the verify payments permission can mark payments paid or rejected. Only the admin can change payment options; changes are logged and all owners are notified.
```

## Step 9 – Spec 7: Maintenance register and downloads
```text
/speckit.specify Add a Maintenance Register screen for owners and admins of the selected block. It shows a table of all flats with flat number, owner name, previous reading, current reading, litres, KL, water charge, fixed maintenance and total, with a totals row, for one month or a chosen range of months such as a financial year. It never shows phone numbers or emails; owners see payment status only for their own flat, and admins see it for all flats. Owners and admins can download the register as PDF, CSV and Excel (.xlsx) with block name, period and generated date in the header. Downloads are available on all plans.
```

## Step 10 – Spec 8: Notification and plan updates
```text
/speckit.specify Update notifications and plans. Owners are notified when the block admin changes. Admins are notified when a secretary makes a change and when a transfer request is accepted, declined or about to expire. The chosen member is reminded one day before a transfer request expires. Remove PDF statements and Excel export from the paid-only features, because register downloads are available on all plans.
```

## Step 11 – Spec 9: Mobile release (later)
```text
/speckit.specify Release the existing app as installable Android and iOS apps from the same codebase without changing business rules or screens. Add an app name, icon and splash screen. Use native push notifications for all existing notifications, the phone camera for meter and receipt photos, direct UPI app opening, and secure on-device sign-in storage. The web app must keep working exactly as before.
```
For this spec's plan, add to the Step 2 prompt: "Build Android and iOS apps with EAS Build on the free plan, use expo-image-picker for photos and secure device storage for sessions, and keep the web build working."

---

## Must-pass tests

| Test | Expected |
|---|---|
| Edit carried-forward previous reading or opening balance | Blocked |
| Edit starting reading or starting balance after the first bill | Blocked |
| Water charge Rs 2,100.20 | Charged Rs 2,101 |
| 15 x Rs 1400 + 8 x Rs 1200; flat uses 15000 L | Water Rs 1,996; bill Rs 2,996 |
| Float/real/JS number used for money | None in the code |
| `supabase db reset` runs all migrations | No errors |
| Search CHECK constraints and validation functions | Length limits use char_length(); no regex repetition count above 255 |
| UPI ID of 300 characters | Rejected by the char_length() check |
| Payment mobile number with 9 digits or letters | Rejected |
| Date field tapped | Calendar opens; invalid dates disabled |
| Super admin opens any apartment | Sees users and finances; action logged |
| Transfer accepted | New = admin + owner; old = owner only |
| Transfer expired or declined | Admin unchanged; Resend available |
| Second transfer while one is pending | Blocked |
| App opened while a transfer is pending | Countdown banner for both |
| Readings-only secretary opens expenses | Blocked |
| Secretary changes payment options or closes a month | Blocked |
| Secretary after end date | Access removed |
| Copy UPI ID / mobile number | Copied; "Copied" shown |
| Owner downloads register as PDF, CSV or Excel | All flats; no phones, emails or others' payment status; totals match |

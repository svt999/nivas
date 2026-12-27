<!--
Sync Impact Report
- Version change: 1.1.0 -> 1.1.1 (PATCH: clarification of the Principle X contrast rule)
- Modified principles: X (contrast follows the prototype's colour pairs; numeric thresholds apply
  to pairs the prototype does not define)
- Added sections: none
- Removed sections: none
- Follow-up TODOs: bring src/theme/index.ts and existing screens in line with
  docs/ui/hybrid-prototype.html (current primary colour and several hard-coded sizes differ);
  add the automated hard-coded-value check and the theme test required by Principle X.
-->
# Nivas Constitution

Nivas is a mobile app used by many apartment societies to manage monthly maintenance. It ships
to Android, iOS and an installable web app from one codebase.

## Core Principles

### I. Single Codebase, Zero-Cost Operation
One codebase MUST produce Android, iOS and installable web (PWA) builds. The system MUST be
runnable at zero cost on free plans of hosting, database, auth and storage services. Any
dependency or service that requires a paid plan to operate the core product MUST NOT be added
without a recorded amendment. Rationale: societies are volunteer-run and cannot absorb fees.

### II. Simplicity for Non-Technical Owners
UI MUST use large tap targets, readable text sizes, plain language and as few steps per task
as possible. A common task (view my bill, enter a reading) MUST NOT need more than three
screens or steps. New screens, options or settings require justification against this rule.

### III. Tenancy Model: Apartment, Block, Role
Every apartment has one or more blocks; an apartment without separate blocks MUST get one
default block named "Main". Each block is managed separately and owns its flats, readings,
tankers, expenses, AMC, payments and balance. Roles are exactly: super admin, apartment admin,
block admin, owner. Only admins add or change data; owners are strictly read-only.

### IV. Database-Enforced Access Control (NON-NEGOTIABLE)
Users MUST see and change data only for the apartments and blocks they belong to, and this MUST
be enforced in the database (e.g. row-level security policies), never only in screens or client
code. Role write permissions MUST also be enforced in the database. Owners MAY see every flat's
bill in their own block but MUST NEVER be able to read other owners' phone numbers or emails
(enforced via column/view-level restriction in the database).

### V. Privacy-Gated Super Admin
The super admin manages the platform but MUST NOT read an apartment's financial data unless
the apartment admin has granted time-limited support access. Grants MUST expire automatically,
be enforced in the database, and every access under a grant MUST be logged.

### VI. Server-Side Money Calculations
All money calculations MUST run on the server, never on the phone; clients only display
results. Rates and averages MUST be computed from totals, never by averaging individual rates.
Amounts MUST be rounded only at the final step. Money MUST use exact decimal or integer-paise
arithmetic, never binary floating point. All amounts are in Indian rupees (INR).

### VII. Units and Meter Readings
Water meter readings are entered in litres and MUST be stored exactly as read. Bills MUST be
calculated in kilolitres (1 KL = 1000 litres) with conversion done only in the server-side
calculation.

### VIII. Immutable Closed Months and Full Audit Trail
Once a month is closed it MUST NOT be editable by any role, enforced in the database.
Corrections MUST be made as adjustment entries in a later open period. Every admin change MUST
be recorded with who made it and when (and what changed); audit records MUST NOT be editable
or deletable by app roles.

### IX. Test-Backed Features (NON-NEGOTIABLE)
Every feature MUST ship with tests. Every feature touching data MUST include tests proving
users cannot read or change data outside their apartment and block, including cross-apartment,
cross-block, owner-write and owner-privacy (phone/email) cases, run against the real database
policies. Money logic MUST have tests for totals-based averages, final-step rounding and
litre-to-kilolitre conversion. A feature without these tests is not done.

### X. Consistent, Accessible UI Design System
Every screen MUST follow the hybrid design in `docs/ui/hybrid-prototype.html` (navy top bar,
blue primary, hero summary card, quick-action tiles, white 16 px-radius cards, status chips, role
bottom navigation). All colours, spacing, radii and type sizes MUST be defined once, in the shared
theme file `src/theme/index.ts` (light and dark), and screens and feature components MUST use
only those theme tokens and the shared components in `src/components/`. Screens and feature
components MUST NOT contain hard-coded colour values, spacing (padding, margin, gap) numbers or
font sizes; a new visual pattern is added to the theme or to a shared component first, then used.
Minimums, which win over any smaller value in the prototype:
- Body text MUST be at least 16 px; secondary text (captions, chips, navigation labels) MUST be at
  least 14 px.
- Every tap target, including text inputs, MUST be at least 48 px high and wide.
- Contrast MUST suit older residents and follow the colour pairs of the prototype
  (`docs/ui/hybrid-prototype.html`), which are accepted as designed in both themes. Any colour
  pair the prototype does not define MUST reach at least 4.5:1 for text and 7:1 for body text
  and money amounts of normal size; a prototype pair MUST NOT be weakened. Status MUST never be
  shown by colour alone (chips carry a text label).
A unit test MUST check the minimum sizes and that every prototype pair keeps its measured
contrast, and an automated check
(lint rule or test) MUST fail on hard-coded colours, spacing and font sizes in `app/` and
`src/features/`. Rationale: residents are often older and non-technical, and one source of design
values keeps every screen readable and consistent.

## Platform & Cost Constraints

- Free-plan limits (storage, requests, row counts) MUST be considered in designs; features
  MUST NOT depend on paid-only capabilities.
- Secrets MUST NOT be committed or shipped in client bundles; clients use only public,
  policy-restricted keys.
- Prefer the simplest solution that meets the principles; extra layers or services require
  written justification in the plan's complexity section.

## Development Workflow & Quality Gates

- Work follows Spec Kit: specify, plan, tasks, implement.
- Plans MUST include a Constitution Check against principles I-X.
- Merge requires passing tests, including the access-isolation tests in Principle IX and the
  theme and hard-coded-value checks in Principle X.
- A new or changed screen is reviewed against `docs/ui/hybrid-prototype.html` for Principle X.
- Schema changes that touch access policies, closing, or audit MUST be reviewed explicitly
  for Principles IV, V and VIII.

## Governance

This constitution supersedes other practices. Amendments require a written change with
rationale, a version bump, and a migration plan for affected code. Versioning is semantic:
MAJOR for removed or redefined principles, MINOR for added or materially expanded guidance,
PATCH for clarifications. All reviews MUST verify compliance, and violations of NON-NEGOTIABLE
principles (IV, IX) block merge. Complexity must be justified.

**Version**: 1.1.1 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-25

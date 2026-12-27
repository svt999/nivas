# Feature Specification: Apartment Onboarding and Access Management

**Feature Branch**: `002-apartment-onboarding-access`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "The super admin can add an apartment with name and address, assign an apartment admin, and suspend or reactivate an apartment. A suspended apartment's users cannot sign in, but its data is kept. The super admin sees only counts of apartments, blocks, flats and active users. The apartment admin can create blocks and assign block admins. If no blocks are created, the apartment uses one default block called Main. Users sign in with an email magic link or Google sign-in; phone number with OTP is available only for paid apartments. A user who belongs to more than one apartment or block can switch between them. The apartment admin can grant the super admin support access for a set number of hours; this access is logged and ends automatically."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Super admin onboards an apartment (Priority: P1)

The super admin adds a new apartment with a name and address and assigns an apartment admin to it, so the apartment can start using the system.

**Why this priority**: Nothing else can happen until an apartment and its admin exist.

**Independent Test**: Create an apartment, assign an admin by email, and confirm the admin can sign in and see that apartment.

**Acceptance Scenarios**:

1. **Given** a signed-in super admin, **When** they submit a name and address, **Then** the apartment is created and appears in their apartment list.
2. **Given** an existing apartment with no admin, **When** the super admin assigns an apartment admin, **Then** that person can sign in and manage the apartment.
3. **Given** a submission with a missing name or address, **When** the super admin saves, **Then** the save is rejected with a clear message.

---

### User Story 2 - Sign in with email link or Google (Priority: P1)

A user signs in with an email magic link or Google sign-in. Phone number with OTP is offered only to users of paid apartments.

**Why this priority**: Every other flow depends on sign-in.

**Independent Test**: Sign in via each method; confirm phone OTP is offered only for a paid apartment.

**Acceptance Scenarios**:

1. **Given** a registered user, **When** they request an email magic link and open it, **Then** they are signed in.
2. **Given** a registered user with a matching Google account, **When** they choose Google sign-in, **Then** they are signed in.
3. **Given** a user of a paid apartment, **When** they choose phone sign-in and enter a valid OTP, **Then** they are signed in.
4. **Given** a user of a non-paid apartment, **When** they view sign-in options, **Then** phone OTP is not available and a phone sign-in attempt is refused.
5. **Given** an unregistered email or account, **When** sign-in is attempted, **Then** access is denied without revealing which apartments exist.

---

### User Story 3 - Super admin suspends or reactivates an apartment (Priority: P2)

The super admin suspends an apartment to block all its users from signing in, and later reactivates it. Data is kept throughout.

**Why this priority**: Core control for non-payment or misuse, but requires onboarding first.

**Independent Test**: Suspend an apartment, confirm its users are blocked, reactivate, confirm access and all data are intact.

**Acceptance Scenarios**:

1. **Given** an active apartment, **When** the super admin suspends it, **Then** its users cannot sign in and signed-in sessions lose access.
2. **Given** a suspended apartment, **When** a user tries to sign in, **Then** they see a message that the apartment is suspended.
3. **Given** a suspended apartment, **When** the super admin reactivates it, **Then** users can sign in again and all prior data is unchanged.
4. **Given** a user who belongs to a suspended and an active apartment, **When** they sign in, **Then** they can access only the active one.

---

### User Story 4 - Super admin platform overview (Priority: P2)

The super admin sees only aggregate counts of apartments, blocks, flats and active users, and no resident or apartment-level detail.

**Why this priority**: Gives oversight while protecting resident privacy.

**Independent Test**: View the overview and confirm four counts are shown and no personal or per-apartment records are exposed.

**Acceptance Scenarios**:

1. **Given** existing data, **When** the super admin opens the overview, **Then** they see counts of apartments, blocks, flats and active users.
2. **Given** the overview, **When** the super admin looks for resident or flat details, **Then** none are shown unless support access has been granted (Story 7).

---

### User Story 5 - Apartment admin creates blocks and assigns block admins (Priority: P2)

The apartment admin creates blocks and assigns a block admin to each. If no blocks are created, the apartment operates with a single default block named "Main".

**Why this priority**: Structures the apartment for day-to-day management.

**Independent Test**: In a new apartment, confirm "Main" exists; create a block, assign a block admin, and confirm that person can manage that block.

**Acceptance Scenarios**:

1. **Given** a new apartment with no blocks created, **When** the apartment admin views blocks, **Then** one default block "Main" is present.
2. **Given** an apartment admin, **When** they create a block with a name, **Then** it appears in the apartment.
3. **Given** a block, **When** the apartment admin assigns a block admin, **Then** that person can manage that block only.
4. **Given** a block name already used in the apartment, **When** the admin saves, **Then** the save is rejected.

---

### User Story 6 - Switch between apartments and blocks (Priority: P3)

A user who belongs to more than one apartment or block can switch between them.

**Why this priority**: Needed only for multi-membership users.

**Independent Test**: With a user in two blocks, switch and confirm the visible data changes to the selected block.

**Acceptance Scenarios**:

1. **Given** a user in multiple apartments or blocks, **When** they open the switcher, **Then** all their memberships are listed.
2. **Given** the switcher, **When** they select another, **Then** all data shown reflects only that selection.
3. **Given** a user with a single membership, **When** they use the app, **Then** no switcher is shown.

---

### User Story 7 - Time-limited support access (Priority: P3)

The apartment admin grants the super admin support access for a set number of hours. The grant and its use are logged, and access ends automatically.

**Why this priority**: Enables support without permanent access to private data.

**Independent Test**: Grant 2 hours, confirm access and log entries, confirm access ends after expiry.

**Acceptance Scenarios**:

1. **Given** no active grant, **When** the super admin tries to view apartment details, **Then** access is denied.
2. **Given** an apartment admin, **When** they grant access for a number of hours, **Then** the super admin can view that apartment's details until expiry.
3. **Given** an active grant, **When** the time elapses, **Then** access ends without manual action.
4. **Given** any grant, use or expiry, **When** the log is viewed, **Then** each event is recorded with who, when and duration.
5. **Given** an active grant, **When** the apartment admin revokes it early, **Then** access ends immediately.

---

### Edge Cases

- Apartment admin is removed or replaced: the previous admin loses access immediately; the apartment is never left without a path to assign a new admin by the super admin.
- Suspension while a user is mid-session: access is withdrawn on the next action.
- Apartment suspended while a support grant is active: the grant is unusable for the suspended period and still expires on schedule.
- Hours value of zero, negative, or above the maximum: rejected.
- Same person is admin of an apartment and member elsewhere: switcher lists both.
- Apartment with created blocks later has all of them removed: "Main" is not recreated implicitly unless the apartment has no blocks (assumed to follow the same default rule).
- Phone OTP user whose apartment stops being paid: phone sign-in is refused; other methods still work.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The super admin MUST be able to create an apartment with a required name and address.
- **FR-002**: The super admin MUST be able to assign and change an apartment admin for an apartment.
- **FR-003**: The super admin MUST be able to suspend and reactivate an apartment.
- **FR-004**: Users of a suspended apartment MUST be unable to sign in, and existing sessions MUST lose access to it.
- **FR-005**: Suspension MUST NOT delete or alter any apartment data; reactivation MUST restore access to the same data.
- **FR-006**: The super admin's default view MUST show only counts of apartments, blocks, flats and active users.
- **FR-007**: The super admin MUST NOT see resident personal data or per-apartment records except under an active support grant.
- **FR-008**: The apartment admin MUST be able to create blocks and assign a block admin to each.
- **FR-009**: An apartment with no created blocks MUST operate with one default block named "Main".
- **FR-010**: Block names MUST be unique within an apartment.
- **FR-011**: A block admin MUST only be able to manage the block(s) assigned to them.
- **FR-012**: Users MUST be able to sign in with an email magic link.
- **FR-013**: Users MUST be able to sign in with Google.
- **FR-014**: Phone number with OTP sign-in MUST be available only to users of paid apartments and refused otherwise.
- **FR-015**: Sign-in MUST be limited to registered users; failures MUST NOT reveal apartment or user existence.
- **FR-016**: Users belonging to more than one apartment or block MUST be able to switch between them, and displayed data MUST be scoped to the current selection.
- **FR-017**: The apartment admin MUST be able to grant the super admin support access for a specified whole number of hours, within a maximum limit.
- **FR-018**: Support access MUST end automatically at expiry and MUST be revocable early by the apartment admin.
- **FR-019**: Support grants, each use of support access, revocations and expiries MUST be logged and viewable by the apartment admin.
- **FR-020**: Apartment creation, admin assignment, suspension and reactivation MUST be recorded in the audit history.

### Key Entities

- **Apartment**: A residential community with name, address, status (active or suspended) and paid or non-paid plan.
- **Block**: A subdivision of an apartment with a name unique within it; every apartment has at least the default "Main".
- **Membership**: Links a user to an apartment and optionally a block with a role (super admin, apartment admin, block admin, other).
- **Support Access Grant**: Time-limited permission from an apartment admin to the super admin, with start, duration, expiry, revoked state.
- **Support Access Log Entry**: Record of a grant, use, revocation or expiry.
- **Platform Overview Counts**: Aggregate totals of apartments, blocks, flats and active users.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A super admin can create an apartment and assign its admin in under 3 minutes.
- **SC-002**: 100% of suspended-apartment sign-in attempts are refused, and 100% of its data is intact after reactivation.
- **SC-003**: Suspension takes effect for all users of the apartment within 1 minute.
- **SC-004**: The super admin overview exposes zero resident-level or per-apartment records without an active grant.
- **SC-005**: Support access ends within 1 minute of its expiry in 100% of cases.
- **SC-006**: 100% of support grants and uses appear in the log.
- **SC-007**: 95% of users sign in successfully on first attempt using email link or Google.
- **SC-008**: Phone OTP is offered to 0% of non-paid apartment users.
- **SC-009**: A multi-membership user can switch context in under 10 seconds with no data from the previous context visible.

## Assumptions

- The super admin is a platform-level role, seeded outside this feature and not tied to any apartment.
- Users must already be registered (invited or assigned) before they can sign in; no open self-signup.
- Paid versus non-paid status is an existing attribute of an apartment set outside this feature; billing is out of scope.
- Support access is read-only for the super admin unless stated otherwise later.
- Maximum support access duration defaults to 72 hours.
- An "active user" is one who has signed in within the last 30 days.
- Builds on existing flats, settings, invitations and audit capabilities from feature 001.
- Block admins can be assigned only from users already invited to the apartment.

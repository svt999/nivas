# Feature Specification: Hybrid UI Restyle

**Feature Branch**: `005-hybrid-ui-restyle`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Restyle every existing screen to match the design in docs/ui/hybrid-prototype.html, without changing any business rules, calculations, data or permissions. Create one shared theme and reusable components: top bar with apartment, block, flat and month; blue summary card for the key amount; four quick-action tiles; white detail cards with an icon beside each line item; status chips (green paid, red pending, amber warning); primary and outlined buttons; and bottom navigation (owners: Home, Bills, Block, Profile; admins: Home, Flats, Reports, Settings). Apply them to all screens built so far: sign-in, apartment and block setup, flats and settings, tanker entries, meter readings and bills, expenses and AMC. Add a greeting on owner and admin home. Support light and dark themes, show amounts in Indian format, and work well on 360–400 px phone screens and centred on larger web screens. All existing tests must still pass."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One consistent look across the app (Priority: P1)

Every screen looks like it belongs to the same app, following the hybrid design: navy top bar, blue primary colour, white rounded cards, status chips, and primary and outlined buttons. The look comes from one shared theme and a set of reusable components.

**Why this priority**: Everything else in this feature is built on the shared theme and components.

**Independent Test**: Open any screen in light and dark mode and compare it with the prototype; change one theme value and confirm every screen follows.

**Acceptance Scenarios**:

1. **Given** any existing screen, **When** it is opened, **Then** it uses the shared top bar, cards, chips and buttons and matches the prototype's colours, rounded corners and spacing.
2. **Given** the device is set to dark mode, **When** any screen is opened, **Then** it uses the dark palette from the prototype and stays readable.
3. **Given** the shared theme's primary colour is changed in the one theme file, **When** the app is reloaded, **Then** every screen shows the new colour with no other edits.
4. **Given** a loading, empty or error state on any screen, **When** it appears, **Then** it uses the same styling as the rest of the app.
5. **Given** a dialog, confirmation or message bar, **When** it appears, **Then** it uses the same colours, text sizes and button styles.

---

### User Story 2 - Top bar and bottom navigation by role (Priority: P1)

A top bar shows where the user is: apartment, block, flat (for owners) and month where a month applies. A bottom navigation bar lets the user move between the main areas: owners see Home, Bills, Block and Profile; admins see Home, Flats, Reports and Settings.

**Why this priority**: Navigation is what lets users reach every restyled screen.

**Independent Test**: Sign in as an owner and as an admin and confirm each sees the right tabs, that the top bar shows the right context, and that every tab opens.

**Acceptance Scenarios**:

1. **Given** an owner signed in, **When** any main screen is open, **Then** the bottom bar shows Home, Bills, Block and Profile with the current one highlighted.
2. **Given** a block admin or apartment admin signed in, **When** any main screen is open, **Then** the bottom bar shows Home, Flats, Reports and Settings.
3. **Given** a user with several apartments or blocks, **When** they change the selected one, **Then** the top bar and the bottom bar follow the role they hold there.
4. **Given** a screen tied to a month, **When** it is open, **Then** the top bar shows the month.
5. **Given** a tab whose feature is not built yet, **When** the user taps it, **Then** they see a clear "coming soon" screen in the same style and can return.
6. **Given** a phone keyboard is open, **When** the user types, **Then** the bottom bar does not cover the field being edited.

---

### User Story 3 - Greeting and home screens (Priority: P1)

Owner and admin home screens greet the user and show a blue summary card with the key amount, four quick-action tiles, and white detail cards.

**Why this priority**: The home screen is the first thing every user sees and sets the tone of the app.

**Independent Test**: Sign in as an owner and as an admin and check the greeting, summary card, tiles and detail cards against the prototype using existing data.

**Acceptance Scenarios**:

1. **Given** an owner with a generated bill, **When** they open Home, **Then** they see "Namaste, <first name>", a blue card with their latest bill total, four quick-action tiles (Pay, Bills, Water, Expenses), and a white card listing water and maintenance with an icon beside each line.
2. **Given** an admin, **When** they open Home, **Then** they see the greeting, a blue card with the month's tanker total cost and KL delivered, four quick-action tiles, and white cards for readings entered and bills status.
3. **Given** an owner with no bill yet, **When** they open Home, **Then** the blue card says no bill has been generated yet, in the same style.
4. **Given** a tile whose feature is not built yet (Pay, Expenses), **When** it is tapped, **Then** it opens the "coming soon" screen.
5. **Given** a name is not known (an admin without a stored name), **When** Home opens, **Then** the greeting uses the person's email name, or just "Namaste" if neither is available.

---

### User Story 4 - Restyle every existing screen (Priority: P2)

All screens built so far use the shared components: sign-in, apartment and block setup (including Add apartment), flats list, flat details and forms, apartment and block settings, tanker deliveries and the Add delivery form, meter readings and bills. Expenses and AMC screens follow the same design when they are built.

**Why this priority**: Delivers the visible result for every existing feature, once the shared pieces exist.

**Independent Test**: Walk through each listed screen in light and dark mode and confirm it matches the prototype's patterns, with every action and value unchanged.

**Acceptance Scenarios**:

1. **Given** the flats list, **When** it is opened, **Then** each flat is a white card line with an icon, number, owner name and status chips (green joined, red or amber invite states), with Add flat as a primary button.
2. **Given** the tanker month screen, **When** it is opened, **Then** a blue card shows total tankers, total cost and KL with the average rate and cost per KL, followed by white cards for each delivery and a primary "Add delivery" button.
3. **Given** the meter readings screen, **When** it is opened, **Then** a blue card shows the month's rate and how many flats are entered, and each flat is a white card line with its previous reading, an input of at least 48 px and litres used, with Generate bills as a primary button.
4. **Given** the bills screen, **When** it is opened, **Then** each bill is a white card with icons beside water and maintenance lines, the total prominent, and the out-of-date and changed states shown as amber chips.
5. **Given** the sign-in screen, **When** it is opened, **Then** it shows the app name, the email field, a primary "Send link" button and an outlined Google button in the same style.
6. **Given** settings, apartment and block setup forms, **When** they are opened, **Then** fields, hints, errors and buttons use the shared form styling.
7. **Given** any restyled screen, **When** an action is taken, **Then** the same business result occurs as before: same values, same calculations, same permissions and same error messages.

---

### User Story 5 - Readable and responsive for everyone (Priority: P2)

Screens are comfortable for older residents: large text, large tap targets, strong contrast, Indian-format amounts, and layouts that work on 360 to 400 px phones and sit centred on larger web screens.

**Why this priority**: The audience is non-technical and often older; this is the reason for the redesign.

**Independent Test**: Check each screen at 360 and 400 px and at a desktop width, in both themes, for text size, tap targets, contrast, number formats and layout.

**Acceptance Scenarios**:

1. **Given** any screen, **When** it is shown, **Then** body text is at least 16 px, secondary text at least 14 px, and every tap target at least 48 px.
2. **Given** an amount, **When** it is shown, **Then** it uses Indian grouping (for example ₹1,00,000 and ₹2,996) and litres and KL use the same grouping.
3. **Given** a 360 px wide phone, **When** any screen is shown, **Then** nothing is cut off and nothing needs horizontal scrolling.
4. **Given** a desktop browser, **When** a screen is shown, **Then** the content sits centred in a column of a comfortable width, with the top bar and bottom bar aligned to it.
5. **Given** the browser text size is raised, **When** screens are shown, **Then** text grows and layouts stay usable without overlap.
6. **Given** status chips, **When** they are shown, **Then** each carries a text label as well as its colour.

---

### User Story 6 - Nothing else changes (Priority: P3)

The restyle does not change any business rules, calculations, data, permissions or error messages, and all existing tests still pass.

**Why this priority**: Protects the correctness already built; it is a gate more than a feature.

**Independent Test**: Run the whole existing test suite and the database tests; compare outputs before and after for the same data.

**Acceptance Scenarios**:

1. **Given** the existing automated tests, **When** they are run after the restyle, **Then** all pass without weakening any assertion about rules, amounts or access.
2. **Given** the same stored data, **When** any screen is shown, **Then** every value (amounts, litres, dates, names) is identical to before the restyle.
3. **Given** a user without permission for an action, **When** they open the restyled screen, **Then** the same controls are hidden or refused as before.

---

### Edge Cases

- Very long apartment, block, owner or vendor names wrap or shorten without hiding the amount or breaking the layout.
- A user who is an owner in one block and an admin in another sees the matching bottom bar after switching.
- The super admin (no apartment) sees a simple top bar and the Add apartment screen in the same style; the four role tab sets do not apply to them.
- Dark mode in a mobile browser follows the device setting and switches without a reload.
- Dialogs and the message bar stay above the bottom bar and keep the minimum sizes.
- Network errors and empty lists use the shared states.
- A screen opened by a direct link still shows the correct top bar and bottom bar.
- The month shown in the top bar matches the month used for the data on that screen.
- Browser zoom or larger text never hides the primary button behind the bottom bar.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST have one shared theme defining colours (light and dark), spacing, corner radii and type sizes, matching `docs/ui/hybrid-prototype.html`, and every screen MUST take its look only from that theme.
- **FR-002**: The app MUST provide reusable components for: top bar, blue summary card, quick-action tile row, white detail card with an icon beside each line item, status chip, primary and outlined buttons, bottom navigation, and shared loading, empty and error states.
- **FR-003**: Screens MUST NOT contain hard-coded colours, spacing or font sizes.
- **FR-004**: The top bar MUST show apartment, block, flat (for owners) and the month where a screen applies, and MUST follow the selected scope.
- **FR-005**: Owners MUST see a bottom navigation with Home, Bills, Block and Profile; admins MUST see Home, Flats, Reports and Settings; the highlighted item MUST match the current screen.
- **FR-006**: Owner and admin Home MUST show a greeting, a blue summary card, four quick-action tiles and white detail cards, populated from existing data only.
- **FR-007**: Navigation items and tiles whose feature is not built MUST open a "coming soon" screen in the shared style.
- **FR-008**: The restyle MUST cover sign-in, Add apartment, apartment and block settings, flats list, flat details and forms, tanker deliveries and the Add delivery form, meter readings, bills, and the greeting, home and profile screens; expenses and AMC screens MUST use the same components when they are built.
- **FR-009**: Status chips MUST use green for paid or joined, red for pending or problem, and amber for warning or out of date, and MUST include a text label.
- **FR-010**: Body text MUST be at least 16 px, secondary text at least 14 px, and every tap target at least 48 px.
- **FR-011**: Text contrast MUST be at least 4.5:1, and 7:1 for body text and amounts, in both themes.
- **FR-012**: Amounts MUST be shown in Indian number format, and litres and KL MUST use the same digit grouping.
- **FR-013**: Layouts MUST work from 360 to 400 px wide with no horizontal scrolling, and on larger web screens the content MUST be centred in a column of comfortable width.
- **FR-014**: Light and dark themes MUST both be supported and follow the device setting.
- **FR-015**: The restyle MUST NOT change any business rule, calculation, stored data, permission, or error message.
- **FR-016**: All existing automated tests MUST pass; tests MAY be updated only for changed layout or wording and MUST NOT weaken assertions about rules, amounts or access.
- **FR-017**: A unit test MUST check the theme's contrast ratios and minimum sizes, and an automated check MUST fail on hard-coded colours, spacing and font sizes in screens and feature components.

### Key Entities

- **Theme**: The single set of colours (light and dark), spacing scale, radii and type sizes used by every screen.
- **Shared Components**: The reusable building blocks (top bar, summary card, tiles, detail card, chip, buttons, bottom navigation, shared states).
- **Navigation Set**: The bottom tabs for a role (owner or admin) and the destination of each.
- **Home Summary**: The greeting, key amount, tiles and detail cards shown on Home for a role, built from data that already exists.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of existing screens use the shared theme and components; the automated check finds zero hard-coded colours, spacing or font sizes in screens and feature components.
- **SC-002**: 100% of existing automated tests pass after the restyle, with no weakened assertions about rules, amounts or access.
- **SC-003**: 100% of tap targets are at least 48 px and 100% of body text is at least 16 px on every screen.
- **SC-004**: Text contrast meets 4.5:1 everywhere and 7:1 for body text and amounts, in both themes, verified by a test.
- **SC-005**: Every screen shows without horizontal scrolling at 360 px and 400 px widths, and is centred at 1024 px and wider.
- **SC-006**: Changing the primary colour in the single theme file changes every screen with no other edit.
- **SC-007**: 100% of amounts are shown in Indian format.
- **SC-008**: A first-time owner finds their bill from Home in one tap (the Bills tab or tile) and 90% do so without help.
- **SC-009**: Every value shown (amounts, litres, dates, names) is identical before and after the restyle for the same data.

## Assumptions

- Builds on features 001 to 004 and on Principle X of the constitution (hybrid design, shared theme, minimum sizes and contrast).
- Where the prototype shows text under the constitution's minimums (11 to 13 px labels, 44 px inputs), the constitution's minimums win.
- Expenses and AMC screens, payments (Pay), reports, balances and due dates do not exist yet, so they are not restyled now; their tiles and tabs open "coming soon", and Home uses only data that exists today.
- Owner Home's key amount is the latest generated bill total; admin Home's key amount is the month's total tanker cost, until balances exist.
- Owner Block tab shows the block's read-only tanker summary; Profile shows the person's name, email, role, scope switch and sign-out; Admin Reports is "coming soon"; admin Settings holds the existing apartment and block settings.
- The greeting uses the owner's first name for owners, the name part of the email for admins, and falls back to "Namaste".
- "Comfortable width" on large screens means about 640 px.
- Dark mode follows the device setting; there is no in-app switch.
- The super admin keeps the Add apartment screen restyled but has no tab set until their pages exist.
- Icons use the project's existing icon set, with emoji from the prototype not required.

# Contract: Screens

All screens: mobile-browser first, large tap targets, light and dark themes, one primary colour, plain language, at most 3 steps per task.

| Route | Who | Content | Key behaviours |
|---|---|---|---|
| `blocks/[blockId]/billing/index` | block admin | Month picker (default: previous month), month rate card (total tanker cost, total KL, cost per KL), one list of all active flats, "Generate bills" | Each row: flat number, owner name, previous reading (padded to the meter digits), a field for the current reading, litres used, status chip, photo button. Save on blur or Save button per row. A lower reading opens the rolled-over or replaced dialog; a warning opens the confirm dialog. Generate is disabled with a clear reason until every flat has a reading and the month has tanker entries. |
| `blocks/[blockId]/billing/bills` | block admin; owner | Bill list for the month: previous, current, litres, water, fixed, total | After regeneration shows a "Changed bills" summary with old and new totals and the number unchanged; a banner "Bills are out of date" with Regenerate when inputs changed. Owners see only their own bill, read-only. |

Dialogs:

- **Lower reading**: "This reading is lower than the last one." Choices: Rolled over (shows the computed litres), Meter replaced (asks new starting reading and a note).
- **Usage warning**: "Usage is more than double the usual" or "Usage is close to zero", showing the litres, with Confirm and Change.

Shared rules:

- The selected block comes from the scope switcher; switching block reloads and clears cached billing data.
- Money and litres are formatted with `formatPaise`, `formatKl` and `padReading`; the client previews litres used with a pure subtraction that mirrors the database, and never computes money.
- Photos: choose or take a picture, shown resized before upload; failure to upload keeps the reading saved.
- Server messages come from `userMessage()` using the codes in [database-api.md](./database-api.md).

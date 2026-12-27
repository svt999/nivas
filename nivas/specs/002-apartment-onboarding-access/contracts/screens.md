# Contract: Screens

All screens: mobile-browser first, large tap targets, light and dark themes, one primary colour, plain language, at most 3 steps per task.

| Route | Who | Content | Key behaviours |
|---|---|---|---|
| `(auth)/sign-in` | everyone | Email field with "Send link", "Continue with Google", phone option when enabled | Same neutral message for unknown emails; suspended-apartment message after gate |
| `(app)/admin/index` | super admin | Four count cards; apartment list (name, address, status, plan) | No resident data; "Add apartment" button |
| `(app)/admin/apartments/new` | super admin | Name, address, apartment admin email | Zod validation; one Save step |
| `(app)/admin/apartments/[apartmentId]` | super admin | Details, admin assignment, Suspend or Reactivate | Confirmation dialog explaining data is kept; link to support view when a grant is active |
| `(app)/apartment/blocks` | apartment admin | Block list (starts with `Main`), add block, assign block admin | Duplicate name message |
| `(app)/apartment/support-access` | apartment admin | Hours presets (2, 8, 24, 72) and custom, active grant with countdown, Revoke, log list | Hours 1–72 validated |
| `(app)/support/[apartmentId]` | super admin | Read-only blocks and flats summary, expiry countdown | Redirects away when the grant ends |
| Scope switcher (header) | multi-membership users | List of apartments and blocks | Hidden for one membership; clears cached data on switch |
| Suspended notice | affected users | "This apartment is suspended. Contact your apartment admin." | Signs the user out |

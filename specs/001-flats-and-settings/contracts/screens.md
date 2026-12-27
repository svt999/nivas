# Contract: Screens (UI)

All screens work in a mobile browser first (web release), with large tap targets (min 48 dp) and plain language. Each primary task takes at most 3 steps (Principle II). Routes are Expo Router paths; `[blockId]` is the selected block.

| Route | Who | Purpose | Key elements |
|---|---|---|---|
| `/(app)/blocks/[blockId]/flats` | Admin; Owner (read-only) | Flat list | Flat number, owner name, status chips (Inactive, Not invited / Invited / Joined / Invite expired — admins only). Admin FAB "Add flat". Owners see no contact info. |
| `/(app)/blocks/[blockId]/flats/new` | Admin | Add flat (1 screen) | Flat number, owner name, email, mobile, meter digits (pre-filled), starting reading. "Save" and "Save & invite". |
| `/(app)/blocks/[blockId]/flats/[flatId]` | Admin | Flat details/edit | Edit fields; meter section disabled with explanation when locked; Invite/Resend; Deactivate/Reactivate; Delete (only without history); owner-replacement warning dialog when changing email or mobile on a joined flat (adds "this person is the block admin and will lose the admin role" when applicable); "Make block admin" with confirmation on joined flats. List shows a "Block admin" chip. |
| `/(app)/blocks/[blockId]/settings` | AA, BA edit; Owner read | Block settings | Each setting shows value + "From apartment" or "Overridden" chip; "Use apartment value" action per overridden setting. Owners see fixed maintenance and billing day only. |
| `/(app)/apartment/settings` | AA | Apartment defaults | Five fields with defaults; tanker rate shows "Not set" until entered. |

Inputs: rupee fields accept digits with up to 2 decimals and show `₹`; capacity in KL; starting reading shown padded to the meter's digits. Errors use the messages in [database-api.md](./database-api.md#error-codes).

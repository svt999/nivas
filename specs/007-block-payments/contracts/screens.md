# Contract: Screens

Hybrid design (`docs/ui/hybrid-prototype.html`), theme tokens and shared components only (Principle X). Every screen works in a mobile browser.

| Route | Who | Content |
|---|---|---|
| `blocks/[blockId]/payment-details` | admin (owners: read-only view) | Form: account name, bank, account number, IFSC, UPI ID, QR upload with preview; Save; change history. Linked from Settings. |
| `blocks/[blockId]/pay` | owner (Pay tile) | For each owned flat's latest bill: hero card with amount due and status chip; "Pay via UPI" (hidden when no details or nothing due); QR image and bank details; "I have paid" button; payment history with rejection reasons. Notice banner when details changed, with "OK" to dismiss. |
| `blocks/[blockId]/pay/report?billId=` | owner | "I have paid" form: amount (pre-filled with due), payment date (today), 12-digit UPI reference, optional screenshot; Submit. |
| `blocks/[blockId]/payments` | admin (Verify tile) | Tabs/sections: "Waiting" list (flat, month, amount vs bill, ref, date, screenshot thumbnail; Verify / Reject buttons) and month overview (each flat: total, paid, due, status chip; "Record cash" action; "Undo" on verified payments). |
| Dialogs | admin | Reject (reason required), Undo (reason required), Record cash (amount pre-filled with due, date today, note). |

Steps: owner pays in 3 steps (open Pay → Pay via UPI → I have paid + submit). Admin verifies in 2 taps.
Status chips always carry text: Unpaid, Waiting for verification, Partly paid · ₹X due, Paid, Paid (cash), Rejected.

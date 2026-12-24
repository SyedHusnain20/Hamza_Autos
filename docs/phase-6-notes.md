# Phase 6: suppliers and purchases

## Built
Supplier list, form, archive and khata with running balance. Purchase form with item search, quick add of a
supplier or item, paid now, keyboard flow. Purchase list with filters, detail view, void.

## Money rules still unconfirmed
- Purchase void: returns first, then refund or keep as advance (built this way, confirm).
- Voiding a sale return also voids its cash refund.
- A named customer may pay more than the bill; a walk-in pays exactly.

## Choices to confirm
- "Paid now" cannot be more than the purchase total. Older dues are paid on the Payments screen (Phase 8).
- A supplier with a balance cannot be archived. A void that leaves a balance restores an archived supplier.
- The opening balance can be edited; each change is written to the audit log.
- A purchase line with cost 0 needs a confirmation.

## Not built
A4 purchase voucher (optional in the roadmap). Warning when leaving a half-entered purchase (Phase 12).
Purchase returns screen (Phase 10).

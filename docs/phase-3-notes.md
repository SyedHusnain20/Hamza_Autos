# Phase 3: status (24 December 2026)

## Built
The Phase 3 engine: migrations 0001 and 0002, costing, all document types, their voids, ledger queries,
integrity checks, unit and property tests.

## Money rules decided by the developer (24 December 2026)
- Purchase void or return: NO cost correction line. Stock value drops by the entry's price, stops at zero,
  and is zero when no pieces remain (section 4.2). Nothing extra goes to profit and loss.
- Voiding a sale return is refused if stock would go negative.
- Voiding a sale: returns first, then refund or keep as advance. Walk-in: refund only.
- Stock adjustments can be voided.

## Known effects of the no-correction rule
- Buy 10 at 100 and 10 at 1,000 by mistake, sell 10, void the mistake, re-enter at 100: that sale keeps cost 5,500.
- Sell only 5 before voiding: the 5 pieces left are valued at 0.
- So integrity check 4.9 #5 (void and re-post equals never mistaking) holds only if nothing happened in between.

## Choices to confirm (not decided by the developer)
- Purchase void follows the sale rule: returns first, then refund from supplier or keep as advance.
- Voiding a sale return also voids its cash refund.
- Sale void and sale return void use the same stop-at-zero value rule.
- A named customer may pay more than the bill. A walk-in pays exactly.

## Other notes
- SQL lives in the service modules; there is no separate repository layer.
- Partial sale returns are rounded on running totals, so returning everything equals the bill and cost exactly.
- A failed migration is rolled back by its transaction; the backup file is kept beside the database.
- Sample data loader not built: the shopkeeper's data has not been collected.

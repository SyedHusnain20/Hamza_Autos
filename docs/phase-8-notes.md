# Auto Parts Khata: Phase 8 (Payments and Party Khata)

## Changes in Phase 8

**What was built**
- Payments screen: received, paid, refund to customer, refund from supplier; search; void with a reason.
- Khata: date range, payment method, statement Print, Save PDF, Copy as picture. Typed notes are not on the statement.

**Your decisions**
- Paying more than is due becomes an advance, after a warning.
- A refund cannot be more than the advance.
- Money received on a bill can be voided, with a warning about the reprinted bill.
- A sale return's refund is voided only with its return.
- Payments apply to the party's balance, not to a bill.
- Phase 7 choices kept.

**Also fixed:** archived parties take no new payment; voiding a payment restores an archived party that now has a balance.

**Choice I made:** a payment not dated today asks for confirmation, like a sale.

**Files added:** `services/statement.ts`, `screens/payments/PaymentsScreen.tsx`, `tests/unit/payments.test.ts`, `docs/phase-8-notes.md`
**Files changed:** `app-api.ts`, `services/bill.ts`, `services/ledger.ts`, `services/payments.ts`, `Shell.tsx`, `PartiesScreen.tsx`, `shared/` (channels, errors, ipc, parties, purchases), `tests/e2e/sales.spec.ts`
**Files deleted:** none. **New packages:** none. **Database migration:** none.

**Not finished:** sale returns still have no screen (Phase 10). Statement printing on a real printer is untested.

## How to run the app

Close the app. Unzip into a new folder; keep the old folder until you are happy. Your data is in the app-data folder, so it stays.

```powershell
cd <new folder>
npm ci
npm run setup
npm run dev
```

The lock screen appears, and **Payments** in the sidebar now opens a list.

## How to test the app

```powershell
npm test            # 58 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 4 pass
```

Manual steps (use a new test customer with opening balance 5,000):
1. Payments, New payment, receive 1,000. The khata shows "Owes us Rs. 4,000".
2. Receive 5,000. A warning says Rs. 1,000 will be an advance. Save anyway.
3. Refund 1,500 to the customer. It is refused. Refund 1,000: it saves and nothing is due.
4. Void the 1,000 refund. The khata shows an advance of Rs. 1,000.
5. Make a sale with money received, then void that payment. The bill warning appears.
6. In the khata, set From and To, then Print statement, Save PDF and Copy as picture.

## Commit message

```
feat(payments): add payments screen and party statements

- record and void receipts, payments and refunds
- refuse refunds above the advance and payments to archived parties
- keep sale return refunds tied to their return
- add statement date range, print, PDF and picture
```

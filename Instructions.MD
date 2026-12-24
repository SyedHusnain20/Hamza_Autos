# Auto Parts Khata: Phase 7 (Customers and Sales)

## Changes in Phase 7

**What was built**
- **Customers:** add, edit, archive, opening balance, khata with running balance. Customers with a balance and no activity for 30 days are grouped under "Inactive, balance due".
- **Sales:** item search (stock and last sold price), live cost and profit, below-cost warning, bill discount, amount received, walk-in pays in full.
- **Out of stock:** "Add purchase" and "Fix stock" buttons without losing the half-entered sale.
- **Fix stock:** also on the Items screen.
- **Bill:** Print A4, Save PDF, Copy as picture. No cost or profit on it.
- Sales list, sale view and void.

**Your decisions**
- 4b: voiding an overpaid sale gives back only the bill amount.
- 5b: new Fix stock reason "Opening entry mistake". It does not touch profit.
- 6: a reprinted bill shows the previous balance from the day it was made.
- 7: discount on the whole bill only; cheques are recorded as cash or bank.
- 8: backup names include the time, so no backup replaces another. All copies of the latest 30 backup days are kept, plus the last one of each older month.
- 1, 2, 3 were already built this way.

**Files added:** `migrations/0004_sales_screen.sql`, `printer.ts`, `services/bill.ts`, `services/parties.ts`, `shared/parties.ts`, `shared/sales.ts`, `screens/sales/`, `screens/parties/`, `screens/items/FixStock.tsx`, `tests/unit/sales.test.ts`, `tests/e2e/sales.spec.ts`, `docs/phase-7-notes.md`
**Files deleted:** `src/main/services/suppliers.ts`, `screens/purchases/SupplierForm.tsx`, `screens/purchases/SuppliersScreen.tsx` (replaced by the shared customer and supplier screens)
**New packages:** none
**Database migration:** 0004. It runs on first start and first writes `khata.db.before-v4.bak`. After that, the Phase 6 app cannot open the data.

**Choices I made (tell me if any is wrong)**
- "Previous balance" is the balance at the moment of saving, even for a back-dated sale.
- A sale dated other than today asks for confirmation.
- "Opening entry mistake" uses the opening cost, and cannot remove more than was entered as opening stock. It fixes quantity only, not a wrong cost.
- Archived items cannot get stock through Fix stock. A void that returns stock or a balance restores the archived record.
- The supplier and customer lists now show the most recent activity first.

**Not finished**
- Leaving the Sales screen loses a half-entered sale (warning comes in Phase 12).
- Sale returns screen (Phase 10), payments screen (Phase 8).

## How to run the app

Close the app first. Your data stays in the Windows app data folder.

If you copy the zip over your Git folder, delete the three old files too:

```powershell
git rm src/main/services/suppliers.ts src/renderer/screens/purchases/SupplierForm.tsx src/renderer/screens/purchases/SuppliersScreen.tsx
```

Then:

```powershell
npm ci
npm run setup
npm run dev
```

**Sales** and **Customers** in the sidebar now open real screens.

## How to test the app

```powershell
npm test            # 55 tests pass
npm run typecheck
npm run lint
npm run build
npm run test:e2e    # 4 tests pass (run after build)
```

Use made-up data.

| # | Do this | Expected |
|---|---|---|
| 1 | Customers, new "Ali", opening balance 5,000. | "Owes us Rs. 5,000". |
| 2 | Sales, New sale, Ali, add an item costing 100: quantity 2, price 1,000, received 4,000. | Extra 2,000 goes against the old balance; after saving he owes 3,000. |
| 3 | Print A4, Save PDF, Copy as picture (paste into WhatsApp Web). | Previous 5,000, This bill 2,000, Paid 4,000, New 3,000. No cost or profit. |
| 4 | Void it, "Give back Rs. 2,000". | Marked VOID, stock back, Ali owes 3,000. |
| 5 | Type a price below cost. | Line turns red, "Below cost". Saving is still allowed. |
| 6 | Add an item with 0 stock. | "Out of stock" with Add purchase and Fix stock. |
| 7 | Walk-in sale. | No received box; paid in full. |
| 8 | New item with 100 pieces at 100. Fix stock: remove 90, "Opening entry mistake". | 10 left, value 1,000. |
| 9 | Settings, Back up now twice. | Two entries with times. |
| 10 | Make a bill with 40 or more lines and save as PDF. | Shop header repeats on page 2. |

## Commit message

```
feat(sales): add customers, sales entry and A4 bill

- add customer list, form and khata
- add sale entry with live cost, profit and stock guard
- add bill print, PDF and picture copy
- refund only the bill amount when voiding an overpaid sale
- add fix stock dialog and opening entry mistake reason
- keep the previous balance shown on each bill
- add time to backup file names
- add migration 0004 and tests
```

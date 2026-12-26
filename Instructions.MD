# Auto Parts Khata: Phase 10 (Returns, Voids, Stock Adjustments, Money Entries)

## Changes in Phase 10

**What was built**
- **Sale return:** open a bill and press **Return items**. The screen shows the return value and the cash to give back before you save.
- **Purchase return:** the same button on a purchase.
- **Voiding a return:** from the list of returns under the bill or purchase. A reason is required.
- **Items > Adjustments:** list, search, filter by date and reason, void. Click an item name for its history.
- **Fix stock:** now has a date and asks before saving a back-dated one.
- **Item history:** shows the reason of each adjustment.
- **Daily ledger > Transfers and owner money:** move money between cash, bank and wallet, or record money the owner took or added. It does not change profit. These also show in the Day book.
- **Sales:** profit is now net of returns, and returned pieces are shown.

**Your decisions (D-59 to D-66 in the roadmap)**
1. Transfer and Owner took / added money were added.
2. A named customer gets cash only up to the advance held after the return, and never more than the return. A walk-in gets the full value.
3. Return refunds are cash only.
4. A return or void restores archived items, customers and suppliers when stock or money lands on them.
5. A return cannot be dated before its bill.
6. Back-dated returns and adjustments ask first.
7. The bill does not change after a return. There is no return slip.
8. Sale profit is net of returns.
9. A purchase return records no money. Use Payments > Refund from supplier.

**Choices I made (tell me if you want any changed)**
- Money entries are a third tab in Daily ledger. Their numbers start with MV.
- Taking more money than the books show only warns, like an expense.
- While a bill has a return, its Void button is hidden.
- The Returned column and profit per line count only the pieces the customer kept.

**Things to know**
- A customer who paid a bill in full but still owes an older balance gets **no cash** on a return. The value reduces the old balance.
- In the Day book, a sale's profit includes its returns even if they happened on a later day. The day's totals count each return on its own date, so the rows may not add up to the total.
- The money entries list shows the newest 500.

**Files added**
- `src/main/db/migrations/0005_money_moves.sql`, `src/main/services/moves.ts`
- `src/renderer/screens/`: `ReturnForm.tsx`, `ReturnList.tsx`, `VoidBox.tsx`, `items/Adjustments.tsx`, `ledger/MovesView.tsx`
- `tests/unit/returns.test.ts`, `tests/unit/moves.test.ts`, `tests/e2e/returns.spec.ts`

**Files changed**
- `src/main/`: `app-api.ts`, `db/migrate.ts`, and services `returns`, `adjustments`, `sales`, `purchases`, `daybook`, `ledger`, `items`, `settings`, `db`
- `src/shared/`: channels, ipc, errors, items, ledger, sales, purchases, schemas
- `src/renderer/`: `ui.tsx`, sale and purchase views, sales list, items screens, ledger screens
- `tests/property/`: both files. The roadmap in `docs/`.

No files deleted. No new packages.

**Database:** migration `0005` adds one table. A copy of your database is made automatically before it runs (`...before-v5.bak`).

**Not built or not checked**
- Nothing was run on Windows. Phase 9 has not been confirmed on your PC either, so test both.
- The installer (`npm run dist`) and real printing were not checked.

## How to run

In your current app, use **Settings > Back up now**, then close it. Unzip into a new folder and keep the old one until you are happy. Your data is in the Windows app-data folder, so it stays.

```powershell
cd <new folder>
npm ci
npm run setup
npm run dev
```

After your password, the Dashboard opens as before. Once upgraded, this data cannot be opened by the Phase 9 app. To go back, restore the backup you just made.

## How to test

```powershell
npm test            # 81 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 6 pass (always build first)
```

Optional full random run, a few minutes: `$env:PROPERTY_RUNS=10000; npm test`, then `Remove-Item Env:PROPERTY_RUNS`.

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-phase10"
npm run dev
```

In setup, set **First day of use** to one week ago, **Cash** to 10000, and pick an empty test folder for backups.

1. Add item Bearing, NSK, 6204: quantity 10, cost 100. Add customer Ali and a supplier.
2. Purchase 10 at 120 from the supplier, paid nothing.
3. Sell 5 at 150 to Walk-in, received 750. Open the bill, **Return items**, 2. Cash to give back is 300. Save. Bill profit is 120. Items shows 17 pieces, value 1,870.
4. Sell 2 at 150 to Ali, received 100. Return 2 with **Give cash back**. Value 300, cash 100. Ali owes nothing.
5. Void that return. Ali owes 200 again and stock is 15.
6. On the purchase, return 2. Value 240. We owe 960, stock 13. Void it: we owe 1,200, stock 15.
7. Items: Fix stock, remove 1, Damaged. Adjustments shows -110. Net profit on the Dashboard is 90. Void it: net profit is 200.
8. Daily ledger > Transfers and owner money: transfer 5,000 from cash to bank. Dashboard cash is 5,550.
9. Owner took 550 from cash. Cash is 5,000. Void the entry: cash is 5,550.
10. Fix stock dated yesterday: it asks "Save anyway".
11. Daily ledger > Day book: returns, adjustments and money entries are listed, voided ones marked VOID.

When finished, close the app and run `Remove-Item Env:APK_USER_DATA`.

## Commit message

```
feat(returns): add returns, adjustments screen and money entries

- add sale and purchase returns with voids
- cap a named customer's cash refund at the advance held
- add adjustments list, filters and void; date Fix stock
- add transfers and owner money (migration 0005)
- show sale profit net of returns
- extend property tests to returns and money entries
```

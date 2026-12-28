# Auto Parts Khata: Rework Step 9 (Finish)

This is the last rework step.

## What changed

- **Customers and Suppliers** are now tables: Name, Contact, Owes us / We owe. Click anywhere on a row to open the profile.
- New **sort** choice: Most recent activity (default) or Name (A to Z). Search by name or phone is as before.
- Customers who owe money and had no activity for 30 days are still in a separate table below.
- **Panels:** lists and sections are white panels with a thin border. New/Edit customer or supplier and Settings use two columns.
- **Dashboard links:** all six tiles already open their pages, so nothing changed there.
- **Roadmap:** decision log updated (D-67 to D-78) and replaced statements removed.
- Three old unused screens are deleted (they were still in the repo after Step 8).
- No database change. No new packages. No money rule changed.

## Kept as before (you did not answer, so please confirm)

1. A reprint keeps its amounts, but the party's name and phone and the shop details print as they are today.
2. **Sales today** includes khata sales but opens **Counter sale** (walk-in only). I suggest the Daily ledger instead.
3. The New customer/supplier form keeps **address** and **note**.
4. Is the latest GitHub Actions build green? I have not seen it.

## Files

**Added:** `tests/e2e/lists.spec.ts`, `docs/rework-r9-notes.md`

**Changed**
- `src/renderer/screens/`: `parties/` (PartiesScreen, PartyForm, Histories, PaymentHistory, StatementView, Unbilled*), `sales/CounterScreen`, `bills/BillsScreen`, `SettingsScreen`, `items/` (ItemList, Masters), `ledger/` (common, Categories), `purchases/common`
- `tests/e2e/purchases.spec.ts` (supplier list selector)
- `tests/property/engine.test.ts`, `ledger.test.ts` (longer time limit)
- `docs/Auto-Parts-Khata-Roadmap.md`

**Deleted**
- `src/renderer/screens/sales/SalesScreen.tsx`
- `src/renderer/screens/purchases/PurchasesScreen.tsx`, `PurchaseForm.tsx`

## How to run

1. **Settings > Back up now**, then close the app.
2. Copy the zip contents over your project folder and replace files.
3. **Delete the old files.** Copying does not remove them.

```powershell
git rm --ignore-unmatch src/renderer/screens/sales/SalesScreen.tsx src/renderer/screens/purchases/PurchasesScreen.tsx src/renderer/screens/purchases/PurchaseForm.tsx
```

4. Start it:

```powershell
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 103 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 9 pass (build first)
```

The 10,000-run test (about 15 minutes or more):

```powershell
$env:PROPERTY_RUNS=10000; npx vitest run tests/property; Remove-Item Env:PROPERTY_RUNS
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r9"
npm run dev
```

Set **First day of use** to a week ago. On **Items**, add Bearing, NSK, 6204 with a warehouse and **no** opening quantity. On **Customers**, add **Ali** with no opening balance.

1. The menu shows: Dashboard, Customers, Suppliers, Counter sale, Items, Bills, Daily ledger, Reports, Settings.
2. **Counter sale > New counter sale.** Type `6204`, Enter: **Out of stock**. Press **Add purchase**, then **New supplier** Ahmed, quantity 10, cost 100, **Add purchase**.
3. Quantity 4, price 150, discount 50. Total **550**, bill profit **150**. Walk-in pays 550. **Save sale.** SL-000001 opens. Try **Print A4**.
4. **Return items**, 1 piece: cash to give back **Rs. 137.50**. **Save return.** Profit **Rs. 112.50**.
5. **Back to counter sales:** "1 returned", total **550**, profit **112.50**.
6. **Suppliers:** a table. Ahmed shows **We owe Rs. 1,000**. Click the row.
7. **Customers > Ali:** add sale, 2 pieces at 150. He owes **300**.
8. **Customers > New customer:** Aamir, opening balance 500. On his profile record a payment received of 100 dated **yesterday** (Save anyway). He owes **400**.
9. **Customers list:** total owed to us **700**. Default sort: **Ali, then Aamir**. Sort by name: **Aamir, then Ali**. Search `zzz`: "No customer matches the search."
10. **Ali:** record a payment received of 100. Generate a bill with everything: previous balance 0, total **300**, paid **100**, remaining **200**. It also shows on **Bills**.
11. **Ahmed:** pay 1,500. The form warns about an advance. The Suppliers list shows **Advance with supplier Rs. 500**.
12. **Daily ledger:** add a Rent expense of 20.
13. **Dashboard:** profit today **212.50**, sales today **850**, expenses **20**, profit after expenses **192.50**, customers owe us **600**, we owe suppliers **0**. Each tile opens its page.
14. **Settings:** panels in two columns on a wide window.

The 30-day inactive table cannot be tested by hand on new data. Its rule did not change.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Not checked

- Nothing was run on Windows (tests ran on Linux with Node 22). Real printing, the installer and USB/OneDrive backups are not checked.
- I did not click through the manual test above by hand.

## Next

Phase 11 (reports, Excel). Its cash reports no longer apply. I will ask before starting.

## Commit message

```
feat(parties): party tables with sorting and consistent panels

Show customers and suppliers as tables with a sort choice. Use one white
panel style across screens. Update the roadmap decision log, delete three
unused screens and finish the rework.
```

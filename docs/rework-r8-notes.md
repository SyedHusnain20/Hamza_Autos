# Auto Parts Khata: Rework Step 8 (Counter sale and final menu)

## What changed

The menu is now final: **Dashboard, Customers, Suppliers, Counter sale, Items, Bills, Daily ledger, Reports, Settings.** The Sales and Purchases pages are gone.

- **Counter sale page:** walk-in sales only. **New counter sale** takes several items, a discount, full payment, method, date and note, then opens the bill to print.
- **List below it:** Bill, Date, Items, Total, Profit, with search and dates. A row opens the sale to print, return or void.
- **Out of stock during a sale:** **Add purchase** (now the short supplier form) or **Fix stock**. The half-typed sale stays.
- **Khata sales and purchases** are entered on the customer's or supplier's profile, as before.
- **Older records** are on the profile under **Earlier records**. Older walk-in sales are in the Counter sale list.
- Dashboard **Sales today** opens Counter sale.

## Worth knowing

- **You can no longer search all sales or all purchases at once.** Search covers counter sales only. To find a khata sale, a purchase or a supplier's bill number, open that customer or supplier. Reports could bring this back later.
- A purchase added during a counter sale is a normal unbilled purchase. **Pay it on the supplier's profile.** The old form let you pay there and then.
- **Sales today** includes khata sales, but the page it opens lists only counter sales, so the two will not add up.

## Choices I made (NOT confirmed)

- The list shows each bill's total as it was sold, marked "n returned". Profit is after returns.
- The "Money held" column is gone.
- Counter search looks at bill number, item and note.

## Files

**Added**
- `src/renderer/screens/sales/CounterScreen.tsx`
- `docs/rework-r8-notes.md` (a copy of this file)

**Changed**
- `src/renderer/screens/`: `Shell`, `DashboardScreen`, `sales/SaleForm`, `sales/SaleView`, `purchases/PurchaseView`, `parties/QuickPurchase`
- `src/main/services/sales.ts`, `src/shared/sales.ts` (the sale list now says what was sold)
- `tests/e2e/`: `sales`, `purchases`, `returns`, `ledger`, `profiles`

**Deleted**
- `src/renderer/screens/sales/SalesScreen.tsx`
- `src/renderer/screens/purchases/PurchasesScreen.tsx`, `PurchaseForm.tsx`

No new packages. **No database change.**

## Not finished, not checked

- Nothing was run on Windows (tests ran on Linux with Node 22). Real printing is not checked.
- The 10,000-run random test was not repeated. It is due in Step 9.
- Two old engine commands, `purchases.list` and `purchases.create`, are no longer used by any screen. I left them in.

## How to run

1. **Settings > Back up now**, then close the app.
2. Copy the zip contents over your project folder and replace files.
3. **Delete the three old files.** Copying does not remove them.

```powershell
git rm src/renderer/screens/sales/SalesScreen.tsx src/renderer/screens/purchases/PurchasesScreen.tsx src/renderer/screens/purchases/PurchaseForm.tsx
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
npm run test:e2e    # 8 pass (build first)
```

### First, check your own data
Open your normal app. Old khata sales and purchases are on each profile under **Earlier records**. Old walk-in sales are under **Counter sale**.

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r8"
npm run dev
```

Set **First day of use** to a week ago. On **Items**, add Bearing, NSK, 6204 with a warehouse and **no** opening quantity. On **Customers**, add **Ali** with no opening balance.

1. The menu shows the nine pages above, in that order.
2. **Counter sale > New counter sale.** There is no customer box. Type `6204`, Enter: **Out of stock**. Press **Add purchase**, then **New supplier** Ahmed, quantity 10, cost 100, **Add purchase**.
3. Quantity 4, price 150, discount 50. Total **550**, bill profit **150**, walk-in pays **550**. **Save sale.** SL-000001 opens. Try **Print A4**.
4. **Return items**, 1 piece. It shows cash to give back **Rs. 137.50**, with no tick box. **Save return.** Profit: **Rs. 112.50**.
5. **Back to counter sales.** The row shows "1 returned", total **550**, profit **112.50**. Search `6204` finds it; `zzz` finds nothing.
6. **Suppliers > Ahmed:** you owe **1,000**, with the purchase under Purchases (unbilled).
7. **Customers > Ali:** add sale, 2 pieces at 150. He owes **300**.
8. **Dashboard:** profit today **212.50**, sales today **850**. Press **Sales today**: Counter sale opens.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(counter): Counter sale page and final menu

Walk-in sales get their own page. Khata sales and purchases are entered
on profiles. Remove the Sales and Purchases pages and the old purchase
form.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R7kxpBsELvjtLbB8BcWVEb
```

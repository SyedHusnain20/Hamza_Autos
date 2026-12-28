# Auto Parts Khata: Rework Step 7 (Bills)

## What changed

You can now open, print and restore khata bills. **It is safe to make real bills from this step.**

- **Bill view:** items, returned goods, totals and payments. It opens after **Generate bill**, from **Bill history** and from the **Bills** page.
- **Print A4, Save PDF, Copy as picture.** The printed bill has no cost or profit, and typed text is escaped.
- **Return** beside each item (your answer). The return goes on the next bill. The old bill does not change.
- **Restore bill:** asks first, then puts its rows back to unbilled. Balance, stock and profit do not move.
- **Bills page** (new menu item) with All, Customers and Suppliers tabs.

## Worth knowing

If a later bill holds a return for an item on an earlier bill, and you restore only the earlier one, the next bill starts from an advance. Example: a 3,000 sale is on bill 1 and a 1,500 return is on bill 2. Restore bill 1 and generate again: it shows **Previous balance 1,500 (advance)** and grand total 1,500, although the customer paid no advance. The sums are right. To avoid it, restore bill 2 first.

## Choices I made (NOT confirmed)

- A reprint keeps its figures and item names. Party name, phone and shop details show as they are today.
- The printed bill leaves out typed notes and the supplier's bill number.
- "Returns" is printed even when it is 0. Cash handed back is written under the returned item.
- A bill that ends in an advance shows "(advance)" on the Bills page and in Bill history.
- **Bills** sits above Daily ledger until the final menu in Step 8.

## Files

**Added**
- `src/main/services/partyBillDoc.ts`
- `src/renderer/screens/bills/` `BillView.tsx`, `BillsScreen.tsx`, `due.ts`
- `tests/unit/billDocument.test.ts`
- `docs/rework-r7-notes.md` (a copy of this file)

**Changed**
- `src/main/app-api.ts`, `src/main/services/bill.ts` (page style now shared)
- `src/shared/channels.ts`, `ipc.ts` (new commands `partyBills.print`, `pdf`, `png`)
- `src/renderer/screens/Shell.tsx`, `parties/Profile.tsx`, `parties/Unbilled.tsx`, `parties/Histories.tsx`
- `tests/e2e/profiles.spec.ts`

No files deleted, so no `git rm`. No new packages. **No database change.**

## Not finished, not checked

- Nothing was run on Windows (tests ran on Linux with Node 22).
- **Print A4 on a real printer is not checked.** PDF and picture are.
- The 10,000-run random test was not repeated. It is due in Step 9.

## How to run

1. **Settings > Back up now**, then close the app.
2. Copy the zip contents over your project folder and replace files.
3. Start it:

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

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r7"
npm run dev
```

Set **First day of use** to a week ago. On **Items**, add Bearing, NSK, 6204 with a warehouse and **no** opening quantity. Add supplier **Ahmed** (opening balance 100000) and customer **Ali**.

**Ahmed**
1. Add purchase: 20 pieces at 1200. Make a payment of 74000. Card: **You owe Rs. 50,000**.
2. **Generate bill.** **Purchase bill SB-000001** opens: this bill **24,000**, previous balance **100,000**, grand total **124,000**, total paid **74,000**, remaining **50,000**.
3. Try **Save PDF**, **Copy as picture** and **Print A4**. Check the paper has no cost or profit.

**Ali**

4. Add sale: 4 pieces at 1500. Make a payment of 1000. In Sales (unbilled), **Return** 1 piece. Card: **Owes you Rs. 3,500**.
5. **Generate bill.** **CB-000001** opens: this bill **6,000**, previous **0**, grand total **6,000**, returns **1,500**, total paid **1,000**, remaining **3,500**.
6. On the bill, press **Return** beside the item and return 1 piece. The item shows **2 returned**. **The totals stay the same.**
7. **Back to profile.** Card: **2,000**. **Generate bill.** **CB-000002** shows "No items on this bill", previous **3,500**, returns **1,500**, total paid **not paid yet**, remaining **2,000**.
8. **Bills** menu: three bills. Try the three tabs.
9. Open **CB-000002**, **Restore bill**, **Yes, restore**. Do the same for **CB-000001**. Only SB-000001 is left.
10. On Ali's profile the card is still **2,000**. The Generate bill box shows grand total **6,000**, returns **3,000**, payment **1,000**, remaining **2,000**.
11. **Daily ledger:** profit on sales **600**.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(bills): open, print and restore khata bills; Bills page

Bill view with A4 print, PDF and picture, Restore, and Return on each
item. Bills page with All, Customers and Suppliers tabs.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R7kxpBsELvjtLbB8BcWVEb
```

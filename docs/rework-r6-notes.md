# Auto Parts Khata: Rework Step 6 (New profile screens)

## What changed

The customer and supplier profiles are new. Both work the same way, mirrored.

- **Top:** name, and a balance card (**Owes you** / **You owe** / **Advance** / **Settled up**). **Edit** and **Statement** buttons.
- **Add sale / Add purchase:** one item per press, saved at once. Enter goes quantity, price, add, then back to the item search. Customers see profit and a "Below cost" warning.
- **Not enough stock:** **Add purchase** and **Fix stock**, without losing the half-filled sale. Suppliers have **New item**.
- **Make a payment:** as before.
- **Unbilled lists:** sales or purchases (Edit, Delete, Return), returns (Void), payments (Edit, Delete). Tick what goes on the bill.
- **Generate bill:** live totals, then **Generate bill**.
- **Histories:** bills, payments (bill number, "Unbilled" or "Earlier") and earlier records.

**Archiving is removed everywhere** (your decision): customers, suppliers, items, names, companies and warehouses. **Anything you had archived shows again.** An item that never had stock can still be deleted.

## Not on screen yet (Step 7)

- **A bill cannot be opened, printed or restored.** It appears in Bill history only. Anything on it is locked until Restore exists on screen, so **try Generate bill on empty data first.**
- To return pieces of an entry that is already billed, use the **Sales** or **Purchases** page.

## One question before Step 7

The planned bill view has no **Return** button, and Step 8 removes the Sales and Purchases pages. Then a billed item could not be returned. **Should the bill view get a Return button beside each item?** I suggest yes.

## Choices I made (not confirmed)

- An entry dated other than today asks each time, even when the date is kept from the last one.
- "Cost" beside a picked item is its average cost now.

## Files

**Added:** `src/renderer/screens/parties/` `Profile`, `EntryPanel`, `QuickPurchase`, `Unbilled`, `UnbilledEntries`, `UnbilledReturns`, `UnbilledPayments`, `Histories`, `StatementView`, `ask`; `tests/e2e/profiles.spec.ts`; `docs/rework-r6-notes.md`.

**Changed:** the other profile screens, item screens, sale and purchase views and forms, `ui.tsx`, the services (archiving removed), `khata.earlier` command, and the tests that used archiving or the old profile.

No files deleted, no new packages, **no database change** (the columns stay, unused).

## How to run

1. **Settings > Back up now**, then close the app.
2. Copy the zip contents over your project folder and replace files. This zip includes Step 5.
3. Start it:

```powershell
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 98 pass
npm run typecheck
npm run lint
npm run build
npm run test:e2e    # 8 pass (build first)
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r6"
npm run dev
```

Set **First day of use** to a week ago. On **Items**, add Bearing, NSK, 6204 with a warehouse and **no** opening quantity. Add supplier **Ahmed** (opening balance 100000) and customer **Ali**.

**Ahmed**
1. Add purchase: type `nsk`, Enter, `20`, Enter, `1200`, Enter. Card: **You owe Rs. 124,000**.
2. Make a payment of 74000. Card: **Rs. 50,000**.
3. Generate bill box: previous due **100,000**, grand total **124,000**, remaining due **50,000**. Do not generate yet.

**Ali**
4. Add sale: 2 pieces at 1500. It shows total **3,000** and profit **600**. Card: **Owes you Rs. 3,000**.
5. Enter the same sale again: it says "This looks already added". Change nothing and clear the quantity.
6. Make a payment of 1000. Card: **2,000**.
7. In Sales (unbilled), **Edit** the price to 1400. Card: **1,800**.
8. **Return** 1 piece. Card: **400**.
9. Untick the sale: the return unticks with it. Tick it again.
10. The box shows: entries **2,800**, grand total **2,800**, returns **1,400**, payment **1,000**, remaining **400**.
11. Type 30 as a quantity for the bearing: "Only 19 in stock", with **Add purchase** and **Fix stock**.
12. **Generate bill**. You see **CB-000001**; the card stays **400**.
13. **Daily ledger:** profit on sales **200**.

Also check the window both wide and narrow: the two panels sit side by side, or one above the other.

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(parties): new customer and supplier profiles; remove archiving

Add sale/purchase on the profile, unbilled lists with edit, delete and
return, live bill preview and generate, histories and earlier records.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
```

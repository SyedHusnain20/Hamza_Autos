# Auto Parts Khata: Rework Step 5 (Entries and bills, engine only)

## What changed

The rules behind khata entries and bills are built. **No screen has changed.** The new profile screens come in Step 6.

- **Entries:** add, edit and delete one item sold to a customer or bought from a supplier.
- **Payments:** edit and delete a payment that is not on a bill yet.
- **Bills:** unbilled list, preview, generate, restore, list and open. Numbers are `CB-000001` (customers) and `SB-000001` (suppliers).
- **Locks:** anything on a bill cannot be edited, deleted or voided, from old screens too. The message is "This is on bill CB-000001. Restore the bill first."
- **Duplicates:** the app asks before an identical entry is added, and before identical entries are billed.
- **Records from before this step** are not unbilled. Balances, stock and profit do not change on upgrade.

**Your answers, built as confirmed**

1. A new purchase price applies only to the pieces still unsold.
2. A new sale price keeps the item's cost.
3. On a bill, "Returns" is goods value less cash handed back, and "Advance given back" has its own line.

**From now on**, a payment entered on a profile, and a return for a named customer or supplier, is saved as unbilled. You will see them in the unbilled lists in Step 6.

**Migration `0006`** adds the two bill tables and the khata columns, and un-archives every customer and supplier. The app copies the database before it upgrades.

**Files added**
- `src/main/db/migrations/0006_khata_bills.sql`
- `src/main/services/khata.ts`, `partyBills.ts`
- `src/shared/khata.ts`
- `tests/unit/khata.test.ts`, `tests/property/khata.test.ts`
- `docs/rework-r5-notes.md` (a copy of this file)

**Files changed**
- `src/main/`: `app-api.ts`, `db/migrate.ts`, services `db`, `payments`, `purchases`, `returns`, `sales`, `verify`
- `src/shared/`: `channels`, `errors`, `ipc`, `schemas/documents`

No files deleted, so no `git rm`. No new packages.

**Screen commands:** `khata.unbilled`, `add`, `edit`, `delete`, `editPayment`, `deletePayment`; `partyBills.preview`, `generate`, `restore`, `list`, `get`.

## Choices I made (NOT confirmed, please answer)

1. **Which pieces are unsold:** the oldest stock sells first. Pieces bought later are counted as still on the shelf before this entry's pieces. Example: buy 10, buy 10 more, sell 8: only 2 of the first purchase are unsold.
2. **Deleting an edited purchase** takes out what it put into stock. This can differ from quantity x new price. Without this, buying 10 + 10 at 100, selling 8, changing the first to 120 and deleting it left 2 pieces worth 20 each.
3. **Changing a sale's quantity or item** works the cost out again from today's average.
4. **A bill is always dated today.**

Smaller ones:
- An entry with a return cannot be edited (or deleted) until the return is voided.
- A purchase quantity cannot be set below the pieces already gone from stock.
- The bill preview calculates without writing anything. Generating uses the same code.

## Known limit

Returning goods on a purchase takes them out at that purchase's price. After a price edit, if you return more pieces than were unsold at the new price, the remaining stock can be valued too low (or too high if the price went down).

## Not finished, not checked

- No screens for any of this yet (Step 6), and no printed bill (Step 7).
- Nothing was run on Windows (tests ran on Linux with Node 22). Installer and printing not checked.

## How to run

1. In your current app, use **Settings > Back up now**, then close it.
2. Copy the zip contents over your project folder and replace files.
3. Start the app:

```powershell
npm ci
npm run setup
npm run dev
```

After this upgrade, the older app cannot open the database.

## How to test

```powershell
npm test            # 99 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 7 pass (build first)
```

The long random test (about 15 minutes or more):

```powershell
$env:PROPERTY_RUNS=10000; npx vitest run tests/property/khata.test.ts; Remove-Item Env:PROPERTY_RUNS
```

### First, check your own data
Open your normal app after the upgrade. Customer and supplier balances, stock and today's profit must be the same as before.

### Manual test on empty data

There are no screens yet, so part of this is typed into the developer console.

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r5"
npm run dev
```

1. In setup, set **First day of use** to a week ago.
2. **Items:** add Bearing, NSK, 6204 with any warehouse and **no** opening quantity.
3. **Suppliers:** add **Ahmed** with opening balance **100000**.
4. Press **Ctrl+Shift+I** and open **Console**. If it refuses to paste, type `allow pasting` and press Enter.
5. Paste this:

```js
run = async (command, input) => { const r = await window.api.call(command, input); if (!r.ok) throw new Error(r.message); return r.data }
rupees = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k.endsWith('Paisa')).map(([k, v]) => [k.replace('Paisa', ''), v / 100]))
today = new Date().toLocaleDateString('en-CA')
supplier = (await run('suppliers.list', { archived: false }))[0]
item = (await run('items.list', { text: '', warehouseIds: [], stock: 'all', archived: false }))[0]
await run('khata.add', { type: 'supplier', partyId: supplier.id, itemId: item.id, qty: 20, pricePaisa: 120000, businessDate: today })
await run('payments.create', { direction: 'out', partyType: 'supplier', partyId: supplier.id, amountPaisa: 7400000, method: 'cash', businessDate: today })
u = await run('khata.unbilled', { type: 'supplier', partyId: supplier.id })
ticked = { type: 'supplier', partyId: supplier.id, entryIds: u.entries.map((e) => e.id), returnIds: [], paymentIds: u.payments.map((p) => p.id) }
console.table(rupees(await run('partyBills.preview', ticked)))
```

Expected: previous **100000**, subtotal **24000**, total **124000**, paid **74000**, remaining **50000**.

6. Make the bill, then try to delete the entry:

```js
bill = await run('partyBills.generate', ticked)
await run('khata.delete', { type: 'supplier', id: u.entries[0].id })
```

Expected: a red error, "This is on bill SB-000001. Restore the bill first."

7. On screen: **Suppliers** shows Ahmed owed **50,000**. **Daily ledger** shows Purchases **24,000** and Paid to suppliers **74,000**.
8. **Sales:** Walk-in, **18** pieces at **1500**, received **27000**. Profit on sales is **5,400**.
9. Restore the bill and change the purchase price to 1,300:

```js
await run('partyBills.restore', { type: 'supplier', id: bill.id })
await run('khata.edit', { type: 'supplier', id: u.entries[0].id, itemId: item.id, qty: 20, pricePaisa: 130000, businessDate: today })
```

10. Click **Dashboard**, then **Items**: quantity **2**, average cost **1,300**, value **2,600**.
11. Profit on sales is still **5,400**. Ahmed is now owed **52,000**.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(khata): add entries and bills for customers and suppliers (engine)

Migration 0006, entry add/edit/delete, unbilled payments, bill preview,
generate and restore, bill locks and duplicate checks. No screen changes.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
```

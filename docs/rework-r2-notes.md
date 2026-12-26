# Auto Parts Khata: Rework Step 2 (Profit only, no money balances)

## What changed

- **Dashboard:** Profit today (largest), Sales today, Expenses today, Profit after expenses, Customers owe us, We owe suppliers. Each tile opens its screen. Cash in hand is gone.
- **Daily ledger > Day book:** a profit card, Counter sales and Khata sales shown separately, and lists in two columns. The Money table, Close day and "Credit given" are gone.
- **Daily ledger > Profit:** Sales, Sale returns, Cost of pieces sold, Profit on sales, Expenses, Stock loss, Profit after expenses. The sums are the same as before.
- **Removed:** Transfers and owner money, opening cash (setup and Settings), and the "more than the money held" warning on expenses.
- Nothing is deleted from your database. Old transfers, opening cash and day closings stay stored but are no longer shown.

**Files deleted**
- `src/main/services/moves.ts`
- `src/renderer/screens/ledger/MovesView.tsx`, `CloseDay.tsx`
- `tests/unit/moves.test.ts`

**Files added**
- `docs/rework-r2-notes.md` (a copy of this file)

**Files changed**
- `src/main/`: `app-api.ts`, services `daybook`, `ledger`, `settings`, `db`
- `src/shared/`: `ledger`, `ipc`, `channels`, `schemas/documents`
- `src/renderer/screens/`: `DashboardScreen`, `Gate`, `SettingsScreen`, `SettingsFields`, `expenses/ExpenseForm`, `ledger/DayView`, `LedgerScreen`, `ProfitView`, `common`
- `tests/`: unit, property and end-to-end tests

No migration. No new packages.

**Choices I made (tell me if you want any changed)**
- "Refunds" is two tiles, **to customers** and **from suppliers**, because one is money out and the other is money in.
- **Khata sales** means any sale to a named customer. **Counter sales** means walk-in.
- Changing the first day of use still asks first.

**Coming in Step 3:** the Add expense panel in the Day book, and the Expenses page is removed.

**Still open (needed before Step 5)**
1. Editing a purchase price: apply the difference only to unsold pieces?
2. Editing only a sale price: keep the old cost?
3. Bills: "Returns" as goods value minus cash refunded, and "Advance given back" on its own line?
4. Should item and warehouse archiving also be removed, or only customers and suppliers?

**Not checked**
- Nothing was run on Windows (tests ran on Linux with Node 22). Installer and printing not checked.

## How to run

In your current app, use **Settings > Back up now**, then close it.

```powershell
cd <new folder>
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 79 pass (cash and money-entry tests were removed)
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 6 pass (build first)
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r2"
npm run dev
```

Setup now asks for no opening cash.

1. Add the item Bearing, NSK, 6204 (no opening quantity), customer **Ali** and supplier **Ahmed**.
2. **Purchases:** from Ahmed, 100 pieces at 1000, paid nothing.
3. **Sales:** to Ali, 4 pieces at 1250, received nothing. Dashboard: Profit today **1,000**, Sales 5,000, Customers owe us 5,000, We owe suppliers 100,000.
4. **Sales:** Walk-in, 1 piece at 1500, received 1500. Profit today **1,500**, Sales 6,500.
5. **Payments:** receive 3,000 from Ali and pay Ahmed 20,000. Profit stays **1,500**. Ali owes 2,000 and you owe 80,000.
6. **Expenses:** 200 today. Profit today stays 1,500; Profit after expenses **1,300**.
7. **Daily ledger:** Counter sales 1,500, Khata sales 5,000, Money received 4,500, Paid to suppliers 20,000, Purchases 100,000. The Profit tab (Today) ends at 1,300.

When finished, close the app and run `Remove-Item Env:APK_USER_DATA`.

## Commit message

```
feat(ledger): show profit only and remove money balances

- new dashboard tiles and day book profit card
- split counter and khata sales
- remove close day, transfers, owner money and opening cash
- replace cash tests with profit tests
```

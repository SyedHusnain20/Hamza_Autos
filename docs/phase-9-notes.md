# Auto Parts Khata: Phase 9 (Daily Ledger, Expenses, Profit and Loss, Dashboard)

## Changes in Phase 9

**What was built**
- **Dashboard:** today's sales, gross profit, net profit, cash in hand, total customers owe us, total we owe suppliers.
- **Expenses:** add, list, search, date filter, void. Categories can be added, renamed and archived.
- **Daily ledger, Day book:** totals for a chosen day; cash, bank and wallet with opening, in, out and closing; lists of sales, purchases, money in, money out, expenses, returns and stock adjustments.
- **Close day:** type the counted cash. The app keeps expected, counted and difference.
- **Daily ledger, Profit and loss:** any date range, with today and this month buttons.
- **Purchases:** a back-dated purchase now asks before saving.

**Your decisions (D-49 to D-58 in the roadmap)**
1. "Received" is customer money only, in all methods. Refunds are shown separately.
2. "Credit given" is the unpaid part of each bill. A voided payment does not count.
3. Close day is cash only. It can be done again; the old figures are logged.
4. Entries before the first day of use are refused.
5. Future-dated entries are refused.
6. An expense larger than the money held only warns.
7. Voided entries stay in lists, marked VOID, and are not counted.
8. Back-dated purchases ask for confirmation.
9. The dashboard shows both profits and sales as billed. Advances are not taken off the totals.
10. Changing opening cash or the first day of use asks first and is logged. The first day cannot move past existing entries.

**Choices I made (tell me if you want any changed)**
- Profit and loss is a second tab inside Daily ledger.
- The expense warning compares with the money held today, even for a back-dated expense.
- Voided entries do not stop the first day of use being moved later.
- "Credit given" is not reduced by a sale return. Returns have their own box.
- A first day of use in the future is still allowed. Nothing dated can be saved until that day.

**Things to know**
- **There is no way to record cash taken home or deposited in the bank.** Close day will show it as short. Do not enter it as an expense, because that lowers profit. This needs your decision (see the end of this file).
- Voiding an old expense or payment changes that day's figures and every day after it.
- Counting the cash does not correct the app's cash. A shortage stays until you find the missing entry.
- Entries you already made with a date before the first day of use stay, and still count in cash.
- In the day's sales list, the profit on each line ignores returns. The totals include them.

**Files added**
- `src/main/services/`: `dates.ts`, `daybook.ts`
- `src/shared/ledger.ts`
- `src/renderer/screens/`: `DashboardScreen.tsx`, `expenses/` (3 files), `ledger/` (5 files)
- `tests/`: `unit/ledger.test.ts`, `property/ledger.test.ts`, `e2e/ledger.spec.ts`
- `docs/phase-9-notes.md`

**Files changed**
- `src/main/app-api.ts`
- `src/main/services/`: `expenses`, `ledger`, `settings`, `db`, `payments`, `sales`, `purchases`, `returns`, `adjustments`
- `src/shared/`: `channels`, `errors`, `ipc`, `schemas/documents`
- `src/renderer/screens/`: `Shell`, `SettingsScreen`, `PaymentsScreen`, `PurchaseForm`, `SaleForm`
- `docs/Auto-Parts-Khata-Roadmap.md`

**Files deleted:** none. **New packages:** none. **Database migration:** none.

**Not finished:** return screens and the adjustments screen (Phase 10). Stock value, low-stock count, reports and Excel export (Phase 11).

## How to run the app

Before anything, open your current app and use **Settings > Back up now**. Then close it.

Unzip into a new folder and keep the old folder until you are happy. Your data is in the Windows app-data folder, so it stays.

```powershell
cd <new folder>
npm ci
npm run setup
npm run dev
```

The lock screen appears. After your password, the **Dashboard** opens with figures. **Expenses** and **Daily ledger** now work.

## How to test the app

```powershell
npm test            # 71 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 5 pass (always build first)
```

Optional full random run, a few minutes: `$env:PROPERTY_RUNS=10000; npm test`, then `Remove-Item Env:PROPERTY_RUNS`. If it reports a timeout, your PC ran past the time limit; send me the message.

### Manual test on empty data

This uses a throwaway data folder, so your own data is not touched.

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-phase9"
npm run dev
```

In setup, set **First day of use** to one week ago, **Cash** to 10000, and pick an empty test folder for backups (not your real one).

1. Add item Bearing, NSK, code 6204: quantity 10, cost 100.
2. Add customer Ali. Add a supplier with opening balance 5,000.
3. Sell 5 pieces to Ali at 300, received now 1,000.
4. Payments: pay the supplier 3,000 in cash.
5. Expenses: add 300, Rent, cash.
6. Items: Fix stock, remove 1 piece, reason Damaged.
7. Dashboard: sales 1,500; gross profit 1,000; net profit 600; cash 7,700; customers owe 500; we owe 2,000.
8. Daily ledger: received 1,000; credit given 500; stock loss 100. Cash: opening 10,000, in 1,000, out 3,300, closing 7,700.
9. Close day with 7600. It shows "Short by Rs. 100".
10. Void the expense. The close-day box says the app now expects 8,000. Net profit is 900.
11. Profit and loss: This month shows the same net profit, 900.
12. New expense dated yesterday: it warns; "Save anyway" saves it. A date older than one week, or tomorrow, is refused.
13. New purchase dated yesterday: it asks before saving.
14. Settings: change opening cash. It asks before saving.
15. Expenses > Categories: add one, rename it, archive it. It no longer appears in a new expense.

When finished, close the app and run `Remove-Item Env:APK_USER_DATA`.

## Decision needed before go-live

The shopkeeper will take cash home and move money to the bank. The app has no entry for either. I suggest two new entries that change money but not profit: **Transfer** (cash to bank or wallet, and back) and **Owner took / added money**. It needs a small database change. It could be done before or with Phase 10.

## Commit message

```
feat(ledger): add expenses, day book, profit and loss and dashboard

- add expense categories, expense entry, list and void
- add daily totals, money by method, close day and profit and loss
- refuse future dates and dates before the first day of use
- confirm back-dated purchases and opening cash changes

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R7kxp8axDGJzNt3XYfMK9t
```

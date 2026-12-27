# Auto Parts Khata: Rework Step 3 (Expenses in the Daily ledger)

## What changed

- **Daily ledger > Day book:** a new **Add expense** panel. The expense goes on the day you are looking at, and the button shows that date. A day other than today asks once more.
- Expenses in the day book now have a **Void** button (with a reason).
- **New category** and **Manage categories** are in the same panel.
- The **Expenses** page and menu item are gone. The Dashboard tile "Expenses today" now opens the Daily ledger.
- Expense categories can no longer be archived. A category archived earlier shows in the list again.
- Profit sums are unchanged.

**Files added**
- `src/renderer/screens/ledger/ExpensePanel.tsx`
- `docs/rework-r3-notes.md` (a copy of this file)

**Files moved**
- `src/renderer/screens/expenses/Categories.tsx` to `src/renderer/screens/ledger/Categories.tsx`

**Files deleted**
- `src/renderer/screens/expenses/ExpensesScreen.tsx`, `ExpenseForm.tsx`

**Files changed**
- `src/main/`: `app-api.ts`, services `daybook`, `expenses`
- `src/shared/`: `ledger`, `ipc`, `channels`
- `src/renderer/screens/`: `Shell`, `DashboardScreen`, `ledger/DayView`, `ledger/common`
- `tests/`: `unit/ledger.test.ts`, `e2e/ledger.spec.ts`

No migration. No new packages.

## Your decision, 27 December 2026

**Remove archiving from everywhere.**

| What | When |
|---|---|
| Expense categories | Done in this step |
| Customers and suppliers | Step 6 |
| Items and warehouses | Step 6 |

Step 6 must also make every list and picker ignore the old `archived` columns, so nothing stays hidden.
Items that were never used can still be deleted.

## Choices I made (tell me if you want any changed)

- Changing the day empties the expense form, so a typed amount cannot be saved on the wrong day.
- After saving, the whole form is empty again (category "Choose", paid by Cash).
- The old search across all expenses is gone. The day book shows one day; the Profit tab gives the expense total for a date range.
- A category can now only be added or renamed. It cannot be removed from the list. I can add **Delete** for a category that was never used, if you want it.
- Two screen commands that nothing uses any more were removed (`expenses.list`, `expenseCategories.archive`).

## Still open (needed before Step 5)

1. **Editing a purchase price** after some pieces are sold: apply the new price only to unsold pieces? Today: buy 10 at 100, sell 8, change to 120, and the 2 left cost 200 each.
2. **Editing only a sale price:** keep the old cost? Today it can move from 200 to 300.
3. **Bills:** "Returns" as goods value minus cash refunded, and "Advance given back" on its own line? (Needs one more column in the new bill tables.)

## Not checked

- Nothing was run on Windows (tests ran on Linux with Node 22). Installer and printing not checked.

## How to run

1. In your current app, use **Settings > Back up now**, then close it.
2. Copy the zip contents over your project folder and replace files.
3. Remove the old files. This also covers the Step 2 files that are still in the repo:

```powershell
git rm --ignore-unmatch src/renderer/screens/expenses/ExpensesScreen.tsx src/renderer/screens/expenses/ExpenseForm.tsx src/renderer/screens/expenses/Categories.tsx src/main/services/moves.ts src/renderer/screens/ledger/CloseDay.tsx src/renderer/screens/ledger/MovesView.tsx tests/unit/moves.test.ts
```

4. Start the app:

```powershell
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 80 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 6 pass (build first)
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r3"
npm run dev
```

In setup, set **First day of use** to a week ago.

1. Add the item Bearing, NSK, 6204 with opening quantity **10** at cost **100**.
2. **Sales:** Walk-in, 1 piece at 150, received 150.
3. **Daily ledger:** Profit on sales **50**, Profit after expenses **50**.
4. In **Add expense**: Miscellaneous, 20. Profit on sales stays **50**, after expenses **30**, Expenses tile 20.
5. Press **Previous day**. Add Rent, 500. It warns once; press **Add anyway**. Yesterday shows Profit on sales **0** and after expenses **-500**.
6. Press **Today**: still **50** and **30**.
7. Go back to yesterday and **Void** the rent with a reason. After expenses returns to **0** and the line says VOID.
8. **Dashboard:** Expenses today **20**. Click it: the Daily ledger opens.
9. **New category:** add Tea. **Manage categories:** rename it. There is no Archive button.
10. Pick a date before the first day of use: there is no Add expense panel.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(ledger): enter expenses in the day book and remove the Expenses page

Expenses are added and voided for the day shown in the Day book.
Expense categories can no longer be archived.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R7kxpCXaRPqAUBz83X3Tid
```

# Auto Parts Khata: Rework Step 4 (Payments on the profile)

## What changed

- A customer or supplier profile now has a **Make a payment** panel: type, method, date, amount, note.
  - Customer: "Payment received". Supplier: "Payment made".
  - "Give advance back" (supplier: "Advance received back") shows only when there is an advance.
  - It asks once more if the amount is above the due, or the date is not today.
- **Payment history** on the profile, with **Delete** (a reason is needed). Deleting money taken on a sale warns first.
- A refund that belongs to a sale return has no Delete button.
- The **Payments** page and menu item are gone.
- Profit sums are unchanged.

**Files added**
- `src/renderer/screens/parties/PaymentPanel.tsx`, `PaymentHistory.tsx`
- `tests/e2e/payments.spec.ts`
- `docs/rework-r4-notes.md` (a copy of this file)

**Files deleted**
- `src/renderer/screens/payments/PaymentsScreen.tsx`

**Files changed**
- `src/main/`: `app-api.ts`, `services/payments.ts`
- `src/shared/`: `parties`, `ipc`, `channels`
- `src/renderer/screens/`: `Shell`, `parties/PartiesScreen`
- `tests/`: `unit/payments.test.ts`, `e2e/sales.spec.ts`

No migration. No new packages.

## Choices I made (tell me if you want any changed)

- The history has a **Type** column as well as Date, Method, Amount and Source, so an advance given back cannot be mistaken for a payment. A note shows under the type.
- **Source** shows the sale or purchase number the money came with, or "-". Bill numbers, "Unbilled" and "Earlier" come once bills exist.
- A deleted payment leaves the profile. The day book still shows it, marked VOID.
- There is no longer one list of all payments to search. Look on the profile, or in the day book for a date.
- After saving, the form goes back to today and Cash.
- The panel sits above the statement for now. The two-panel layout comes in Step 6.

## Still open (needed before Step 5, which is next)

1. **Editing a purchase price** after some pieces are sold: apply the new price only to unsold pieces? Today: buy 10 at 100, sell 8, change to 120, and the 2 left cost 200 each.
2. **Editing only a sale price:** keep the old cost? Today it can move from 200 to 300.
3. **Bills:** "Returns" as goods value minus cash refunded, and "Advance given back" on its own line? (Needs one more column in the new bill tables.)

## Not checked

- I ran nothing on Windows (tests ran on Linux with Node 22). Installer and printing not checked.

## How to run

1. In your current app, use **Settings > Back up now**, then close it.
2. Copy the zip contents over your project folder and replace files.
3. Remove the old files. The list includes earlier steps' files, in case any are still there:

```powershell
git rm --ignore-unmatch src/renderer/screens/payments/PaymentsScreen.tsx src/renderer/screens/expenses/ExpensesScreen.tsx src/renderer/screens/expenses/ExpenseForm.tsx src/renderer/screens/expenses/Categories.tsx src/main/services/moves.ts src/renderer/screens/ledger/CloseDay.tsx src/renderer/screens/ledger/MovesView.tsx tests/unit/moves.test.ts
```

4. Start the app:

```powershell
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 82 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 7 pass (build first)
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r4"
npm run dev
```

In setup, set **First day of use** to a week ago. Add customer **Ali** with opening balance **8000**, and supplier **Ahmed** with opening balance **100000**.

1. The menu has no Payments.
2. **Customers > Ali:** "Owes us Rs. 8,000". Record **5000**. Now "Owes us Rs. 3,000".
3. **Suppliers > Ahmed:** record **100000**. Now "Nothing due".
4. **Daily ledger:** Money received **5,000**, Paid to suppliers **100,000**, Profit on sales **0**.
5. **Ali:** record **4000**. It warns that Rs. 1,000 is more than is due; press **Save anyway**. Now "Advance from customer Rs. 1,000".
6. Choose **Give advance back**, record **1000**. Now "Nothing due".
7. In Payment history, **Delete** the 5,000 with a reason. Now "Owes us Rs. 5,000".
8. **Daily ledger:** Money received **4,000**, and the 5,000 line says VOID.
9. **Ali:** record **100** with yesterday's date. It warns once. It shows in yesterday's day book, not today's. Ali now owes **4,900**.

When you finish:

```powershell
Remove-Item Env:APK_USER_DATA
```

## Commit message

```
feat(parties): take payments on the profile and remove the Payments page

Customer and supplier profiles record payments and advance refunds,
and list them with delete.

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R7kxpCXaRPqAUBz83X3Tid
```

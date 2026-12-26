# Auto Parts Khata: Rework Step 1 (Supplier overpayment)

## What changed

- You can now pay a supplier **more than the current purchase**. The extra lowers older dues, or becomes an advance.
- The purchase screen shows **Previous due, This purchase, Paid now, Remaining**.
- If you pay more than the whole due, it warns and needs **Save anyway**.
- Voiding a purchase with "gave money back" returns **at most the purchase total**. Anything paid above it stays paid.

**Files added**
- `docs/rework-r1-notes.md` (a copy of this file)

**Files changed**
- `src/main/services/purchases.ts`
- `src/renderer/screens/purchases/PurchaseForm.tsx`, `PurchaseView.tsx`
- `src/renderer/ui.tsx`, `src/shared/errors.ts` (removed `PAID_TOO_MUCH`)
- `tests/unit/purchases.test.ts`, `tests/property/engine.test.ts`, `tests/property/ledger.test.ts`, `tests/e2e/purchases.spec.ts`

No files deleted. No migration. No new packages.

**Choices I made (tell me if you want any changed)**
- Voiding a Rs. 0 purchase that had money paid with it records no refund.
- The second void option now reads "The supplier keeps it (it lowers what we owe, or stays as advance)".

**Decided, not built yet**
- **Remove archiving** for customers and suppliers: archived ones are brought back in Step 5 (migration), and the new profiles in Step 6 have no Archive button. Archiving still works until then.

**Still open (needed before Step 5)**
1. Editing a purchase price: apply the difference only to unsold pieces?
2. Editing only a sale price: keep the old cost?
3. Bills: "Returns" as goods value minus cash refunded, and "Advance given back" on its own line?
4. Should item and warehouse archiving also be removed, or only customers and suppliers?

**Not checked**
- Nothing was run on Windows (tests ran on Linux with Node 22). Installer and printing not checked.

## How to run

```powershell
cd <new folder>
npm ci
npm run setup
npm run dev
```

## How to test

```powershell
npm test            # 84 pass
npm run typecheck   # no errors
npm run lint        # no errors
npm run build
npm run test:e2e    # 6 pass (build first)
```

### Manual test on empty data

```powershell
$env:APK_USER_DATA = "$env:TEMP\apk-r1"
npm run dev
```

Finish setup with an empty test folder for backups.

1. **Suppliers:** add **Ahmed** and **Bilal**, each with an opening balance of 100000 (due). Add the item Bearing, NSK, 6204 with no opening quantity.
2. **Purchases > New purchase:** Ahmed, 20 pieces at 1200, paid 74000. It shows Previous due 100,000, This purchase 24,000, Paid 74,000, Remaining **50,000**. No warning. Save.
3. Open that purchase and press **Void**. It offers to give back **24,000** and says 50,000 stays paid. Choose "gave back" and void. Ahmed: we owe **50,000**.
4. Repeat step 2 for Bilal, then void with "The supplier keeps it". Bilal: we owe **26,000**.
5. New purchase for Ahmed: 1 piece at 1000, paid 60000. It warns that **9,000** will stay as an advance. **Go back** saves nothing. **Save anyway** leaves Advance with supplier **9,000**.

When finished, close the app and run `Remove-Item Env:APK_USER_DATA`.

## Commit message

```
fix(purchases): allow paying suppliers more than the purchase

- remove the paid-too-much refusal so old dues can be paid
- refund at most the purchase total when voiding
- show previous due, paid and remaining, and warn on advances
```

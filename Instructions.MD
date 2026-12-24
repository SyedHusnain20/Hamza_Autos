# Auto Parts Khata: Phase 6 (Suppliers and Purchases)

## Changes in Phase 6

**What was built**
- **Suppliers:** add, edit, archive, opening balance, and a khata with a running balance.
- **Purchases:** choose a supplier, add items by typing, enter quantity and cost, pay part or all now.
- **New supplier** and **New item** buttons inside the purchase, so you do not lose what you typed.
- Purchase list (search, dates, supplier), purchase view, and **Void** with a reason.

**Files added**
- `src/main/services/suppliers.ts`, `src/shared/purchases.ts`
- `src/renderer/screens/purchases/`: `PurchasesScreen`, `PurchaseForm`, `PurchaseView`, `ItemPicker`, `SuppliersScreen`, `SupplierForm`, `common` (`.tsx`)
- `tests/unit/purchases.test.ts`, `tests/e2e/purchases.spec.ts`, `docs/phase-6-notes.md`

**Files changed**
- `src/main/`: `app-api.ts`, `services/purchases.ts`, `services/ledger.ts`
- `src/shared/`: `channels.ts`, `errors.ts`, `ipc.ts`, `schemas/documents.ts`
- `src/renderer/`: `ui.tsx`, `screens/Shell.tsx`, `screens/items/ItemForm.tsx`

**Files deleted:** none. **New packages:** none. **Database migrations:** none.

**Fixes**
- A payment saved with a purchase can no longer appear before it in the khata.
- Pressing save twice quickly cannot save the same entry twice.

**Choices I made (tell me if any is wrong)**
- "Paid now" cannot be more than the purchase total.
- A supplier with a balance cannot be archived.
- The opening balance can be edited, and the change is recorded.
- A cost of 0 asks for confirmation.

**Still unconfirmed:** voiding a paid purchase asks "money given back" or "kept as advance". Confirm this before real use.

**Not finished**
- A4 purchase voucher (optional).
- Leaving the screen loses a half-entered purchase. A warning comes in Phase 12.
- Purchase returns (Phase 10).

## How to run the app

Close the old app, extract the zip into a new folder, then in PowerShell inside it:

```powershell
npm ci
npm run setup
npm run dev
```

Your data stays, because it is kept in the Windows app data folder. If the project is a Git repository, copy these files over it instead. **Purchases** and **Suppliers** in the sidebar now open real screens.

## How to test the app

```powershell
npm test            # 43 tests pass
npm run typecheck
npm run lint
npm run build
npm run test:e2e    # 3 tests pass (run after build)
```

Use made-up data.

| # | Do this | Expected |
|---|---|---|
| 1 | Purchases, New purchase, New supplier "Test Traders". | It is selected in the purchase. |
| 2 | Add an item (or New item). Quantity 10, cost 1200, paid now 4000, Ctrl+Enter. | Number PU-000001, total 12,000, paid 4,000. |
| 3 | Open Items. | Stock is up by 10. |
| 4 | Suppliers, open Test Traders. | Purchase +12,000, Paid -4,000, "We owe Rs. 8,000". |
| 5 | Try paid now higher than the total. | Refused. |
| 6 | Void PU-000001 and choose "keeps it as our advance". | Marked VOID, stock back down, "Advance with supplier Rs. 4,000". |
| 7 | Make another purchase and void it with "gave the money back". | The khata shows a refund received; the balance does not change from step 6. |
| 8 | Search purchases by item code, then by date. | The matching entries show. |

## Commit message

```
feat(purchases): add suppliers and purchase entry

- add supplier list, form, archive and khata
- add purchase entry with item search and quick add
- add purchase list, detail view and void
- refuse overpayment and purchases into archived records
- list a payment after its document in statements
- block a second save while one is running
- add unit and end-to-end tests
```

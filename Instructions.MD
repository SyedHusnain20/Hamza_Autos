# Auto Parts Khata: Phase 5 (Masters and Items)

## Changes in Phase 5

**What was built**
- **Items** screen with four tabs: Items, Names, Companies, Warehouses (add, rename, archive, restore).
- Item form: type to search or add a new name or company, tick warehouses, opening quantity and cost, a warning if the cost is empty, **Save and add next**, **Duplicate**.
- Item list: word search, warehouse chips, filters, column sorting, smooth with 5,000 items.
- Edit, archive, restore, delete (unused items only) and stock history. Click a row to see these buttons; double-click to edit.

**Files added**
- `src/main/db/migrations/0003_master_archive.sql`
- `src/main/services/items.ts`
- `src/shared/items.ts`, `src/shared/movements.ts`
- `src/renderer/screens/items/`: `ItemsScreen`, `ItemList`, `ItemForm`, `Combobox`, `History`, `Masters` (`.tsx`)
- `tests/unit/items.test.ts`, `tests/e2e/items.spec.ts`
- `docs/phase-5-notes.md`

**Files changed**
- `src/main/`: `app-api.ts`, `db/migrate.ts`, `services/masters.ts`, `services/stock.ts`
- `src/shared/`: `channels.ts`, `errors.ts`, `ipc.ts`, `schemas/documents.ts`
- `src/renderer/`: `index.css`, `ui.tsx`, `screens/Shell.tsx`

**Files deleted:** none. **New packages:** none.

**Database migration:** `0003` adds an "archived" flag to item names and companies. It runs by itself at start-up and first saves a copy named `khata.db.before-v3.bak` next to the database.

**Choices I made (tell me if any is wrong)**
- An item that still has stock cannot be archived.
- An item can be deleted only if its stock never moved.
- Archiving a name, company or warehouse only hides it from the lists you pick from. Items keep it.
- Font ligatures are off, so a code like `48x48` is not drawn as `48×48`.

**Not finished**
- A wrong opening quantity or cost **cannot be corrected yet**. That needs Fix stock (Phase 7) or adjustments (Phase 10). Do not type real shop data until then.
- The sample data loader from Phase 3 is still not built.

## How to run the app

Extract the zip into a new folder, then in PowerShell inside it:

```powershell
npm ci
npm run setup
npm run dev
```

Close the old app first. Your password, settings and data stay, because they are kept in the Windows app data folder, not in the project folder. Keep the old project folder until Phase 5 works. If your project is a Git repository, copy these files over it instead and commit.

You should see the lock screen, then **Items** in the sidebar opens the new screen.

## How to test the app

```powershell
npm test            # 38 tests pass
npm run typecheck   # no output after the command lines
npm run lint        # no output after the command lines
npm run build       # ends with "built in ..."
npm run test:e2e    # 2 tests pass (run after build)
```

Manual steps:

| # | Do this | Expected |
|---|---|---|
| 1 | Items, then New item. Add a warehouse "Shop". | It appears ticked. |
| 2 | Using only the keyboard: Bearing, NSK, 10-B80, description, quantity 10, cost 100. Press Ctrl+Enter. | "Saved" message. Name, company and warehouse stay; cursor is in Code. |
| 3 | Type 10-b80 and press Ctrl+Enter. | Refused: the item already exists. |
| 4 | Type 48x48, quantity 2, leave cost empty, Save and close. | A warning. "Save without cost" saves it; the list shows "No cost". |
| 5 | Search `bear 10-b`. | Only 10-B80. |
| 6 | Click the row, then History. | One "Opening stock" line, quantity 10, value 1,000. |
| 7 | Companies tab: rename NSK, then search the new name on the Items tab. | Both items are found. |
| 8 | Click a row with stock, then Archive. | Refused. |
| 9 | Add an item with no opening quantity, archive it, tick Archived, restore it, then delete it. | Each works. |
| 10 | Enter 50 items by keyboard and time it. | Target: under 15 minutes. |

## Commit message

```
feat(items): add masters and item management

- add Items screen with name, company and warehouse masters
- add keyboard item entry with opening stock and duplicate
- add word search, filters, sorting and virtualized list
- add edit, archive, delete unused items and stock history
- add migration 0003 for archiving names and companies
- turn off font ligatures so item codes show as typed
- add unit and end-to-end tests
```

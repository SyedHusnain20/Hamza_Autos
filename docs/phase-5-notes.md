# Phase 5: masters and items

## Built
Items screen with tabs for items, names, companies and warehouses (create, rename, archive). Item form with
search-or-create fields, warehouse ticks, opening quantity and cost, keyboard entry, duplicate. Item list with
word search, warehouse chips, filters (name, company, out of stock, low stock, missing cost, archived), sorting,
only visible rows drawn. Edit, archive, delete unused, stock history.

## Choices to confirm
- An item with stock cannot be archived.
- An item can be deleted only if stock never moved (D-18). A wrong opening quantity or cost cannot be
  corrected until Fix stock (Phase 7) or adjustments (Phase 10).
- Archiving a name, company or warehouse only hides it from pickers.

## Differs from the roadmap
No new libraries: the searchable field and the virtualized list are written in the app.

## Still to check
Entry of 50 items timed on Windows; search speed on the shop laptop. With 5,000 items the database query takes
about 14 ms; redrawing the full list on screen measured about 130 ms on the build machine.

## Not built
Sample data loader (left over from Phase 3).

# Auto Parts Khata: Phase 11, part 1 (Reports)

## What changed
- **Reports** page: sales, purchases, profit (day, month, item, company, name, customer), profit and loss, expenses, stock value, not sold in 90 days, missing cost, customers owe us by age, we owe suppliers.
- **Print A4** and **Export to Excel** (a .csv file that Excel opens).
- No database change. No new packages.

Added: `src/main/services/reports.ts`, `src/shared/reports.ts`, `src/renderer/screens/reports/ReportsScreen.tsx`, `tests/unit/reports.test.ts`.
Changed: `src/shared/channels.ts`, `src/shared/ipc.ts`, `src/main/app-api.ts`, `src/renderer/screens/Shell.tsx`.

## Choices to confirm
1. Age groups are 0-30, 31-60, 61-90 and over 90 days. Payments settle the oldest dues first. The opening balance counts as over 90.
2. "Not sold" means 90 days.
3. In profit by item, company and name, counter discounts are one "Bill discounts" row.

## Not done
Real .xlsx files (ExcelJS), warehouse/company/party filters, low-stock count on the Dashboard, speed test on three years of data.

## Run and test (PowerShell)
```powershell
npm ci
npm run setup
npm test            # 104 pass
npm run typecheck
npm run lint
npm run build
npm run test:e2e    # 9 pass
node scripts/demo-data.mjs
```
On the demo data, open **Reports**:
1. Set From to a date four months ago. **Profit and loss**: note "Profit on sales". **Profit by day** and **Profit by item** totals must equal it.
2. **Customers owe us, by age**: the Total column total equals the Dashboard's "Customers owe us".
3. Press **Print A4**, then **Export to Excel** and open the file.

Not checked: the Reports screen, printing and export were not clicked through. Nothing was run on Windows.

## Commit message
```
feat(reports): add reports with A4 print and CSV export
```

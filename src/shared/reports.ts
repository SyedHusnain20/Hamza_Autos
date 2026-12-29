export const REPORTS = {
  sales: 'Sales', purchases: 'Purchases', profitByDay: 'Profit by day', profitByMonth: 'Profit by month',
  profitByItem: 'Profit by item', profitByCompany: 'Profit by company', profitByName: 'Profit by name',
  profitByCustomer: 'Profit by customer', profitAndLoss: 'Profit and loss', expenses: 'Expense summary',
  stock: 'Stock with value (today)', deadStock: 'Not sold in 90 days (today)', missingCost: 'Items with missing cost (today)',
  receivables: 'Customers owe us, by age (today)', payables: 'We owe suppliers (today)'
}
export type ReportKind = keyof typeof REPORTS
export interface ReportInput { kind: ReportKind; from: string; to: string }
/** Money columns are in paisa. `total` lists the columns that are added up. */
export interface Report { columns: string[]; money: number[]; total: number[]; rows: (string | number)[][] }

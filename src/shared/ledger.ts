export type Method = 'cash' | 'bank' | 'wallet'

export interface ExpenseCategory { id: number; name: string; archived: boolean }
export interface ExpenseFilter { from?: string | undefined; to?: string | undefined; text: string }
export interface ExpenseRow {
  id: number; docNo: string; date: string; category: string; amountPaisa: number; method: Method; note: string; voided: boolean
}

export interface ProfitAndLoss {
  sales: number; saleReturns: number; netSales: number; cogs: number; grossProfit: number
  stockLoss: number; expenses: number; netProfit: number
}

export interface DayTotals extends ProfitAndLoss {
  counterSales: number; khataSales: number; received: number; purchases: number; paidToSuppliers: number
  customerRefunds: number; supplierRefunds: number; purchaseReturns: number
}
interface Listed { docNo: string; voided: boolean }
export interface Day {
  date: string
  beforeGoLive: boolean
  totals: DayTotals
  sales: (Listed & { customer: string; walkIn: boolean; items: string; qty: number; total: number; profit: number })[]
  purchases: (Listed & { supplier: string; items: string; qty: number; total: number })[]
  payments: (Listed & { direction: 'in' | 'out'; refund: boolean; party: string; method: Method; amount: number; bill: string })[]
  expenses: (Listed & { category: string; method: Method; amount: number; note: string })[]
  returns: (Listed & { type: 'sale' | 'purchase'; party: string; total: number })[]
  adjustments: (Listed & { item: string; qty: number; value: number; reason: string })[]
}
export interface Dashboard {
  date: string; sales: number; expenses: number; grossProfit: number; netProfit: number
  receivable: number; payable: number
}

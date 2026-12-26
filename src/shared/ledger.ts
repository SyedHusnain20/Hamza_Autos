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
export type MoveKind = 'transfer' | 'owner_took' | 'owner_added'
export interface MoveRow {
  id: number; docNo: string; date: string; kind: MoveKind; from: Method | null; to: Method | null
  amountPaisa: number; note: string; voided: boolean
}
export interface CashLine { method: Method; opening: number; in: number; out: number; closing: number }

export interface DayTotals extends ProfitAndLoss {
  salesCount: number; received: number; creditGiven: number; purchases: number; paidToSuppliers: number
  customerRefunds: number; supplierRefunds: number; purchaseReturns: number
}
export interface Closing {
  expected: number; counted: number; note: string; closedAt: number
  /** What the app expects now. Differs from `expected` if entries or voids for this day or earlier came later. */
  expectedNow: number
}
interface Listed { docNo: string; voided: boolean }
export interface Day {
  date: string
  beforeGoLive: boolean
  totals: DayTotals
  cash: CashLine[]
  closing: Closing | null
  sales: (Listed & { customer: string; total: number; received: number; profit: number })[]
  purchases: (Listed & { supplier: string; total: number; paid: number })[]
  payments: (Listed & { direction: 'in' | 'out'; refund: boolean; party: string; method: Method; amount: number; bill: string })[]
  expenses: (Listed & { category: string; method: Method; amount: number; note: string })[]
  moves: MoveRow[]
  returns: (Listed & { type: 'sale' | 'purchase'; party: string; total: number })[]
  adjustments: (Listed & { item: string; qty: number; value: number; reason: string })[]
}
export interface Dashboard {
  date: string; salesCount: number; sales: number; grossProfit: number; netProfit: number
  cashInHand: number; receivable: number; payable: number
}

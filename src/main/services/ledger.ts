import type { Database } from 'better-sqlite3'
import { all, one, sum } from './db'

export type PartyType = 'customer' | 'supplier'
export type Method = 'cash' | 'bank' | 'wallet'

// Signed effect of every posted document on a party balance (section 4.6)
const EFFECTS: Record<PartyType, string> = {
  customer: `
    SELECT customer_id party, business_date date, created_at at, doc_no docNo, total_paisa amount FROM sales WHERE status = 'posted'
    UNION ALL SELECT customer_id, business_date, created_at, doc_no, CASE direction WHEN 'in' THEN -amount_paisa ELSE amount_paisa END
      FROM payments WHERE status = 'posted' AND customer_id IS NOT NULL
    UNION ALL SELECT s.customer_id, r.business_date, r.created_at, r.doc_no, -r.total_paisa
      FROM sale_returns r JOIN sales s ON s.id = r.sale_id WHERE r.status = 'posted'`,
  supplier: `
    SELECT supplier_id party, business_date date, created_at at, doc_no docNo, total_paisa amount FROM purchases WHERE status = 'posted'
    UNION ALL SELECT supplier_id, business_date, created_at, doc_no, CASE direction WHEN 'out' THEN -amount_paisa ELSE amount_paisa END
      FROM payments WHERE status = 'posted' AND supplier_id IS NOT NULL
    UNION ALL SELECT p.supplier_id, r.business_date, r.created_at, r.doc_no, -r.total_paisa
      FROM purchase_returns r JOIN purchases p ON p.id = r.purchase_id WHERE r.status = 'posted'`
}

/** Sum and latest date of each party's posted documents. */
export const partyActivity = (db: Database, type: PartyType) =>
  new Map(all<{ party: number; amount: number; last: string }>(db,
    `SELECT party, sum(amount) amount, max(date) last FROM (${EFFECTS[type]}) GROUP BY party`).map((r) => [r.party, r]))

export function statement(db: Database, type: PartyType, partyId: number, from = '0000-01-01', to = '9999-12-31') {
  const party = one<{ o: number }>(db, `SELECT opening_balance_paisa o FROM ${type}s WHERE id = ?`, partyId)
  const opening = party.o + sum(db, `SELECT sum(amount) FROM (${EFFECTS[type]}) WHERE party = ? AND date < ?`, partyId, from)
  let balance = opening
  const rows = all<{ date: string; docNo: string; amount: number; method: string | null }>(db,
    `SELECT date, docNo, amount, (SELECT method FROM payments WHERE doc_no = docNo) method FROM (${EFFECTS[type]}) WHERE party = ? AND date BETWEEN ? AND ? ORDER BY date, at, substr(docNo, 1, 2) IN ('RC', 'PV'), docNo`,
    partyId, from, to).map((r) => ({ ...r, balance: (balance += r.amount) }))
  return { opening, rows, closing: balance }
}

/** Positive: the customer owes the shop, or the shop owes the supplier. */
export const partyBalance = (db: Database, type: PartyType, id: number) => statement(db, type, id).closing

export function profitAndLoss(db: Database, from: string, to: string) {
  const range = (column: string, table: string, where = `status = 'posted'`) =>
    sum(db, `SELECT sum(${column}) FROM ${table} WHERE ${where} AND business_date BETWEEN ? AND ?`, from, to)
  const netSales = range('total_paisa', 'sales') - range('total_paisa', 'sale_returns')
  const cogs = range('cogs_paisa', 'sales') - range('cogs_paisa', 'sale_returns')
  const stockLoss = 0 - range('value_delta_paisa', 'stock_adjustments', `qty_delta < 0 AND reason <> 'opening_mistake' AND status = 'posted'`)
  const expenses = range('amount_paisa', 'expenses')
  const gross = netSales - cogs
  return { netSales, cogs, grossProfit: gross, stockLoss, expenses, netProfit: gross - stockLoss - expenses }
}

/** Balance at the end of a date: opening + payments in - payments out - expenses (section 4.7). */
export function cashBalance(db: Database, method: Method, upTo = '9999-12-31'): number {
  const opening = sum(db, 'SELECT CAST(value AS INTEGER) FROM settings WHERE key = ?', `opening_cash_${method}`)
  return opening
    + sum(db, `SELECT sum(CASE direction WHEN 'in' THEN amount_paisa ELSE -amount_paisa END) FROM payments
        WHERE status = 'posted' AND method = ? AND business_date <= ?`, method, upTo)
    - sum(db, `SELECT sum(amount_paisa) FROM expenses WHERE status = 'posted' AND method = ? AND business_date <= ?`, method, upTo)
}

export function dayTotals(db: Database, date: string) {
  const of = (expr: string, table: string, extra = '') =>
    sum(db, `SELECT ${expr} FROM ${table} WHERE status = 'posted' AND business_date = ? ${extra}`, date)
  return {
    salesCount: of('count(*)', 'sales'),
    sales: of('sum(total_paisa)', 'sales'),
    purchases: of('sum(total_paisa)', 'purchases'),
    received: of('sum(amount_paisa)', 'payments', `AND direction = 'in' AND customer_id IS NOT NULL`),
    paidToSuppliers: of('sum(amount_paisa)', 'payments', `AND direction = 'out' AND supplier_id IS NOT NULL`),
    returns: of('sum(total_paisa)', 'sale_returns'),
    ...profitAndLoss(db, date, date)
  }
}

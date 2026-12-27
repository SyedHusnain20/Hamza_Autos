import type { Database } from 'better-sqlite3'
import type { Dashboard, Day, DayTotals } from '../../shared/ledger'
import { businessDate } from '../../shared/time'
import { all, sum } from './db'
import { listExpenses } from './expenses'
import { NET_PROFIT } from './sales'
import { profitAndLoss } from './ledger'
import { listParties } from './parties'
import { getSetting } from './settings'

export function dayTotals(db: Database, date: string): DayTotals {
  const of = (expr: string, table: string, extra = '') =>
    sum(db, `SELECT ${expr} FROM ${table} WHERE status = 'posted' AND business_date = ? ${extra}`, date)
  const money = (direction: 'in' | 'out', party: 'customer_id' | 'supplier_id') =>
    of('sum(amount_paisa)', 'payments', `AND direction = '${direction}' AND ${party} IS NOT NULL`)
  // Walk-in bills are the counter; every named customer is khata
  const soldTo = (walkIn: 0 | 1) => sum(db, `SELECT sum(s.total_paisa) FROM sales s JOIN customers c ON c.id = s.customer_id
    WHERE s.status = 'posted' AND s.business_date = ? AND c.is_walk_in = ?`, date, walkIn)
  return {
    ...profitAndLoss(db, date, date),
    counterSales: soldTo(1),
    khataSales: soldTo(0),
    received: money('in', 'customer_id'),
    purchases: of('sum(total_paisa)', 'purchases'),
    paidToSuppliers: money('out', 'supplier_id'),
    customerRefunds: money('out', 'customer_id'),
    supplierRefunds: money('in', 'supplier_id'),
    purchaseReturns: of('sum(total_paisa)', 'purchase_returns')
  }
}

/** Everything dated `date`, voided entries included and flagged. */
export function getDay(db: Database, date: string): Day {
  const list = <T extends { voided: boolean }>(sql: string, ...args: unknown[]) =>
    all<Omit<T, 'voided'> & { voided: number }>(db, sql, ...args).map((r) => ({ ...r, voided: r.voided === 1 }) as unknown as T)
  const goLive = getSetting(db, 'go_live_date')

  return {
    date,
    beforeGoLive: goLive !== '' && date < goLive,
    totals: dayTotals(db, date),
    sales: list<Day['sales'][number] & { walkIn: boolean }>(`SELECT s.doc_no docNo, c.name customer, c.is_walk_in walkIn,
      (SELECT group_concat(label_snapshot, ', ') FROM sale_lines WHERE sale_id = s.id) items,
      (SELECT sum(qty) FROM sale_lines WHERE sale_id = s.id) qty, s.total_paisa total,
      ${NET_PROFIT} profit, s.status = 'voided' voided
      FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.business_date = ? ORDER BY s.id`, date)
      .map((r) => ({ ...r, walkIn: Boolean(r.walkIn) })),
    purchases: list<Day['purchases'][number]>(`SELECT p.doc_no docNo, s.name supplier,
      (SELECT group_concat(label_snapshot, ', ') FROM purchase_lines WHERE purchase_id = p.id) items,
      (SELECT sum(qty) FROM purchase_lines WHERE purchase_id = p.id) qty, p.total_paisa total,
      p.status = 'voided' voided FROM purchases p JOIN suppliers s ON s.id = p.supplier_id WHERE p.business_date = ? ORDER BY p.id`, date),
    payments: list<Day['payments'][number] & { refund: boolean }>(`SELECT p.doc_no docNo, p.direction,
      coalesce(c.name, s.name) party, p.method, p.amount_paisa amount, coalesce(sa.doc_no, pu.doc_no, '') bill,
      (p.customer_id IS NOT NULL) = (p.direction = 'out') refund, p.status = 'voided' voided
      FROM payments p LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN sales sa ON sa.id = p.sale_id LEFT JOIN purchases pu ON pu.id = p.purchase_id
      WHERE p.business_date = ? ORDER BY p.id`, date).map((r) => ({ ...r, refund: Boolean(r.refund) })),
    expenses: listExpenses(db, { from: date, to: date, text: '' }).reverse()
      .map((e) => ({ id: e.id, docNo: e.docNo, category: e.category, method: e.method, amount: e.amountPaisa, note: e.note, voided: e.voided })),
    returns: list<Day['returns'][number]>(`SELECT r.doc_no docNo, 'sale' type, c.name party, r.total_paisa total,
        r.status = 'voided' voided, r.created_at at FROM sale_returns r JOIN sales s ON s.id = r.sale_id
        JOIN customers c ON c.id = s.customer_id WHERE r.business_date = ?
      UNION ALL SELECT r.doc_no, 'purchase', s.name, r.total_paisa, r.status = 'voided', r.created_at
        FROM purchase_returns r JOIN purchases p ON p.id = r.purchase_id JOIN suppliers s ON s.id = p.supplier_id
        WHERE r.business_date = ? ORDER BY at, docNo`, date, date),
    adjustments: list<Day['adjustments'][number]>(`SELECT a.doc_no docNo, n.name || ' - ' || co.name || ' - ' || i.code item,
      a.qty_delta qty, a.value_delta_paisa value, a.reason, a.status = 'voided' voided
      FROM stock_adjustments a JOIN items i ON i.id = a.item_id JOIN item_names n ON n.id = i.name_id
      JOIN companies co ON co.id = i.company_id WHERE a.business_date = ? ORDER BY a.id`, date)
  }
}

export function getDashboard(db: Database): Dashboard {
  const date = businessDate()
  const t = dayTotals(db, date)
  // Advances are left out, as on the party screens
  const due = (type: 'customer' | 'supplier') => [false, true].flatMap((archived) => listParties(db, type, archived))
    .reduce((total, p) => total + Math.max(0, p.balancePaisa), 0)
  return {
    date, sales: t.sales, expenses: t.expenses, grossProfit: t.grossProfit, netProfit: t.netProfit,
    receivable: due('customer'), payable: due('supplier')
  }
}

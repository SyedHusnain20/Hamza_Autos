import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import type { CashLine, Closing, Dashboard, Day, DayTotals, Method } from '../../shared/ledger'
import { closeDayInput } from '../../shared/schemas/documents'
import { businessDate } from '../../shared/time'
import { assertEntryDate } from './dates'
import { all, audit, run, sum, write } from './db'
import { listExpenses } from './expenses'
import { listMoves } from './moves'
import { NET_PROFIT } from './sales'
import { cashBalance, profitAndLoss } from './ledger'
import { listParties } from './parties'
import { getSetting } from './settings'

const METHODS: readonly Method[] = ['cash', 'bank', 'wallet']

/** Money received against a sale that has not been voided. Refunds are not taken off. */
const RECEIVED = `coalesce((SELECT sum(amount_paisa) FROM payments
  WHERE sale_id = s.id AND direction = 'in' AND status = 'posted'), 0)`

export function dayTotals(db: Database, date: string): DayTotals {
  const of = (expr: string, table: string, extra = '') =>
    sum(db, `SELECT ${expr} FROM ${table} WHERE status = 'posted' AND business_date = ? ${extra}`, date)
  const money = (direction: 'in' | 'out', party: 'customer_id' | 'supplier_id') =>
    of('sum(amount_paisa)', 'payments', `AND direction = '${direction}' AND ${party} IS NOT NULL`)
  return {
    ...profitAndLoss(db, date, date),
    salesCount: of('count(*)', 'sales'),
    received: money('in', 'customer_id'),
    // Bill by bill, so that money paid above one bill does not hide credit on another
    creditGiven: sum(db, `SELECT sum(max(0, s.total_paisa - ${RECEIVED})) FROM sales s
      WHERE s.status = 'posted' AND s.business_date = ?`, date),
    purchases: of('sum(total_paisa)', 'purchases'),
    paidToSuppliers: money('out', 'supplier_id'),
    customerRefunds: money('out', 'customer_id'),
    supplierRefunds: money('in', 'supplier_id'),
    purchaseReturns: of('sum(total_paisa)', 'purchase_returns')
  }
}

export function cashLines(db: Database, date: string): CashLine[] {
  const payments = (method: Method, direction: 'in' | 'out') => sum(db, `SELECT sum(amount_paisa) FROM payments
    WHERE status = 'posted' AND method = ? AND direction = ? AND business_date = ?`, method, direction, date)
  const moved = (column: 'from_method' | 'to_method', method: Method) => sum(db, `SELECT sum(amount_paisa) FROM money_moves
    WHERE status = 'posted' AND ${column} = ? AND business_date = ?`, method, date)
  return METHODS.map((method) => {
    const into = payments(method, 'in') + moved('to_method', method)
    const out = payments(method, 'out') + moved('from_method', method) + sum(db,
      `SELECT sum(amount_paisa) FROM expenses WHERE status = 'posted' AND method = ? AND business_date = ?`, method, date)
    const closing = cashBalance(db, method, date)
    return { method, opening: closing - into + out, in: into, out, closing }
  })
}

function closingOf(db: Database, date: string): Closing | null {
  const [row] = all<Omit<Closing, 'expectedNow'>>(db, `SELECT expected_cash_paisa expected, counted_cash_paisa counted,
    coalesce(note, '') note, closed_at closedAt FROM day_closings WHERE business_date = ?`, date)
  return row ? { ...row, expectedNow: cashBalance(db, 'cash', date) } : null
}

/** Stores what was counted beside what was expected. It does not lock the day. */
export function closeDay(db: Database, input: z.input<typeof closeDayInput>): void {
  const p = closeDayInput.parse(input)
  write(db, () => {
    assertEntryDate(db, p.date)
    const old = closingOf(db, p.date)
    if (old) audit(db, 'reclose_day', 'day_closings', null,
      `${p.date}: was expected ${old.expected}, counted ${old.counted}, note "${old.note}"`)
    run(db, `INSERT INTO day_closings (business_date, expected_cash_paisa, counted_cash_paisa, note, closed_at) VALUES (?,?,?,?,?)
      ON CONFLICT(business_date) DO UPDATE SET expected_cash_paisa = excluded.expected_cash_paisa,
      counted_cash_paisa = excluded.counted_cash_paisa, note = excluded.note, closed_at = excluded.closed_at`,
      p.date, cashBalance(db, 'cash', p.date), p.countedPaisa, p.note ?? null, Date.now())
  })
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
    cash: cashLines(db, date),
    closing: closingOf(db, date),
    sales: list<Day['sales'][number]>(`SELECT s.doc_no docNo, c.name customer, s.total_paisa total, ${RECEIVED} received,
      ${NET_PROFIT} profit, s.status = 'voided' voided
      FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.business_date = ? ORDER BY s.id`, date),
    purchases: list<Day['purchases'][number]>(`SELECT p.doc_no docNo, s.name supplier, p.total_paisa total,
      coalesce((SELECT sum(amount_paisa) FROM payments WHERE purchase_id = p.id AND direction = 'out' AND status = 'posted'), 0) paid,
      p.status = 'voided' voided FROM purchases p JOIN suppliers s ON s.id = p.supplier_id WHERE p.business_date = ? ORDER BY p.id`, date),
    payments: list<Day['payments'][number] & { refund: boolean }>(`SELECT p.doc_no docNo, p.direction,
      coalesce(c.name, s.name) party, p.method, p.amount_paisa amount, coalesce(sa.doc_no, pu.doc_no, '') bill,
      (p.customer_id IS NOT NULL) = (p.direction = 'out') refund, p.status = 'voided' voided
      FROM payments p LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN sales sa ON sa.id = p.sale_id LEFT JOIN purchases pu ON pu.id = p.purchase_id
      WHERE p.business_date = ? ORDER BY p.id`, date).map((r) => ({ ...r, refund: Boolean(r.refund) })),
    expenses: listExpenses(db, { from: date, to: date, text: '' }).reverse()
      .map((e) => ({ docNo: e.docNo, category: e.category, method: e.method, amount: e.amountPaisa, note: e.note, voided: e.voided })),
    moves: listMoves(db, date, date).reverse(),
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
    date, salesCount: t.salesCount, sales: t.sales, grossProfit: t.grossProfit, netProfit: t.netProfit,
    cashInHand: cashBalance(db, 'cash', date), receivable: due('customer'), payable: due('supplier')
  }
}

export const balances = (db: Database): Record<Method, number> => {
  const today = businessDate()
  return { cash: cashBalance(db, 'cash', today), bank: cashBalance(db, 'bank', today), wallet: cashBalance(db, 'wallet', today) }
}

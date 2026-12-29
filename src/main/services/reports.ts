import type { Database } from 'better-sqlite3'
import { formatMoney } from '../../shared/money'
import type { Report, ReportInput, ReportKind } from '../../shared/reports'
import { businessDate } from '../../shared/time'
import { STYLE, esc } from './bill'
import { all } from './db'
import { profitAndLoss } from './ledger'
import { listParties } from './parties'

// Sales and sale returns, each on its own date, as the day book counts them
const SALES = `(SELECT s.business_date date, s.doc_no doc, c.name party, s.total_paisa amount, s.total_paisa - s.cogs_paisa profit
  FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.status = 'posted'
  UNION ALL SELECT r.business_date, r.doc_no, c.name, -r.total_paisa, r.cogs_paisa - r.total_paisa
  FROM sale_returns r JOIN sales s ON s.id = r.sale_id JOIN customers c ON c.id = s.customer_id WHERE r.status = 'posted')`
const LINES = `(SELECT s.business_date date, l.item_id item, l.qty, l.line_total_paisa amount, l.line_total_paisa - l.cogs_paisa profit
  FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status = 'posted'
  UNION ALL SELECT r.business_date, l.item_id, -l.qty, -l.value_paisa, l.cogs_paisa - l.value_paisa
  FROM sale_return_lines l JOIN sale_returns r ON r.id = l.sale_return_id WHERE r.status = 'posted'
  UNION ALL SELECT business_date, NULL, 0, -discount_paisa, -discount_paisa FROM sales WHERE status = 'posted' AND discount_paisa > 0)`
const ITEM = `items i JOIN item_names n ON n.id = i.name_id JOIN companies m ON m.id = i.company_id`
const LABEL = `n.name || ' - ' || m.name || ' - ' || i.code`

export function getReport(db: Database, { kind, from, to }: ReportInput): Report {
  const rows = (sql: string, ...args: unknown[]) => db.prepare(sql).raw().all(...args) as (string | number)[][]
  const make = (columns: string[], money: number[], data: (string | number)[][], total: number[] = money): Report =>
    ({ columns, money, rows: data, total })
  const grouped = (title: string, key: string) => make([title, 'Sales', 'Profit'], [1, 2],
    rows(`SELECT ${key} k, sum(amount), sum(profit) FROM ${SALES} WHERE date BETWEEN ? AND ? GROUP BY k ORDER BY k`, from, to))
  const byItem = (title: string, key: string) => make([title, 'Pieces', 'Sales', 'Profit'], [2, 3],
    rows(`SELECT coalesce(${key}, 'Bill discounts') k, sum(t.qty), sum(t.amount), sum(t.profit) FROM ${LINES} t
      LEFT JOIN (${ITEM}) ON i.id = t.item WHERE t.date BETWEEN ? AND ? GROUP BY k ORDER BY sum(t.profit) DESC`, from, to), [1, 2, 3])

  const reports: Record<ReportKind, () => Report> = {
    sales: () => make(['Date', 'Number', 'Customer', 'Amount', 'Profit'], [3, 4],
      rows(`SELECT date, doc, party, amount, profit FROM ${SALES} WHERE date BETWEEN ? AND ? ORDER BY date, doc`, from, to)),
    purchases: () => make(['Date', 'Number', 'Supplier', 'Amount'], [3], rows(`SELECT date, doc, party, amount FROM (
      SELECT p.business_date date, p.doc_no doc, s.name party, p.total_paisa amount
      FROM purchases p JOIN suppliers s ON s.id = p.supplier_id WHERE p.status = 'posted'
      UNION ALL SELECT r.business_date, r.doc_no, s.name, -r.total_paisa FROM purchase_returns r
      JOIN purchases p ON p.id = r.purchase_id JOIN suppliers s ON s.id = p.supplier_id WHERE r.status = 'posted')
      WHERE date BETWEEN ? AND ? ORDER BY date, doc`, from, to)),
    profitByDay: () => grouped('Day', 'date'),
    profitByMonth: () => grouped('Month', 'substr(date, 1, 7)'),
    profitByCustomer: () => grouped('Customer', 'party'),
    profitByItem: () => byItem('Item', LABEL),
    profitByCompany: () => byItem('Company', 'm.name'),
    profitByName: () => byItem('Name', 'n.name'),
    stock: () => make(['Item', 'Pieces', 'Value'], [2],
      rows(`SELECT ${LABEL} k, i.qty_on_hand, i.stock_value_paisa FROM ${ITEM} WHERE i.qty_on_hand > 0 ORDER BY k`), [1, 2]),
    // In stock and not sold in the last 90 days
    deadStock: () => make(['Item', 'Pieces', 'Value'], [2], rows(`SELECT ${LABEL} k, i.qty_on_hand, i.stock_value_paisa
      FROM ${ITEM} WHERE i.qty_on_hand > 0 AND NOT EXISTS (SELECT 1 FROM sale_lines l JOIN sales s ON s.id = l.sale_id
      WHERE l.item_id = i.id AND s.status = 'posted' AND s.business_date > ?) ORDER BY i.stock_value_paisa DESC`,
      businessDate(Date.now() - 90 * 86_400_000)), [1, 2]),
    missingCost: () => make(['Item', 'Pieces'], [],
      rows(`SELECT ${LABEL} k, i.qty_on_hand FROM ${ITEM} WHERE i.qty_on_hand > 0 AND i.stock_value_paisa = 0 ORDER BY k`), [1]),
    // Payments settle the oldest dues first, so what is still owed is the newest sales
    receivables: () => make(['Customer', '0-30 days', '31-60', '61-90', 'Over 90', 'Total'], [1, 2, 3, 4, 5],
      listParties(db, 'customer').filter((p) => p.balancePaisa > 0).map((p) => {
        const age = [0, 0, 0, 0]
        let left = p.balancePaisa
        for (const s of all<{ date: string; amount: number }>(db, `SELECT business_date date, total_paisa amount FROM sales
          WHERE customer_id = ? AND status = 'posted' ORDER BY business_date DESC`, p.id)) {
          const used = Math.min(left, s.amount)
          const days = (Date.parse(businessDate(Date.now())) - Date.parse(s.date)) / 86_400_000
          const slot = days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3
          age[slot] = age[slot]! + used
          left -= used
        }
        age[3] = age[3]! + left // opening balance
        return [p.name, ...age, p.balancePaisa]
      })),
    payables: () => make(['Supplier', 'We owe'], [1],
      listParties(db, 'supplier').filter((p) => p.balancePaisa > 0).map((p) => [p.name, p.balancePaisa])),
    expenses: () => make(['Category', 'Amount'], [1], rows(`SELECT c.name, sum(e.amount_paisa) FROM expenses e
      JOIN expense_categories c ON c.id = e.category_id WHERE e.status = 'posted' AND e.business_date BETWEEN ? AND ?
      GROUP BY c.name ORDER BY c.name`, from, to)),
    profitAndLoss: () => {
      const p = profitAndLoss(db, from, to)
      return make(['Line', 'Amount'], [1], [['Sales', p.sales], ['Sale returns', -p.saleReturns], ['Cost of pieces sold', -p.cogs],
        ['Profit on sales', p.grossProfit], ['Stock loss', -p.stockLoss], ['Expenses', -p.expenses],
        ['Profit after expenses', p.netProfit]], [])
    }
  }
  return reports[kind]()
}

export function reportHtml(db: Database, input: ReportInput & { title: string }, shop: string): string {
  const r = getReport(db, input)
  const tr = (cells: (string | number)[], tag = 'td') => `<tr>${cells.map((c, i) =>
    `<${tag} style="text-align:${i && typeof c === 'number' ? 'right' : 'left'}">${esc(
      typeof c === 'number' && r.money.includes(i) ? formatMoney(c) : String(c))}</${tag}>`).join('')}</tr>`
  const totals = r.columns.map((_, i) => (r.total.includes(i) ? r.rows.reduce((t, row) => t + Number(row[i]), 0) : i ? '' : 'Total'))
  return `<!doctype html><meta charset="utf-8"><style>${STYLE}</style><h1>${esc(shop)}</h1>
<h2>${esc(input.title)}</h2><p>${input.from} to ${input.to}</p>
<table style="width:100%"><thead>${tr(r.columns, 'th')}</thead><tbody>${r.rows.map((row) => tr(row)).join('')}${r.total.length ? tr(totals, 'th') : ''}</tbody></table>`
}

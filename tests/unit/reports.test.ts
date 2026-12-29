import { expect, test } from 'vitest'
import { profitAndLoss } from '../../src/main/services/ledger'
import { getReport } from '../../src/main/services/reports'
import { createSaleReturn } from '../../src/main/services/returns'
import { createSale } from '../../src/main/services/sales'
import { REPORTS, type ReportKind } from '../../src/shared/reports'
import { D, rs, shop } from '../helpers/shop'

test('every report runs, and the profit reports agree with the day book', () => {
  const s = shop(), a = s.item('A', 10, rs(60))
  const saleId = createSale(s.db, { customerId: s.customer, businessDate: D, discountPaisa: rs(10),
    lines: [{ itemId: a, qty: 3, unitPricePaisa: rs(100) }], receivedPaisa: rs(50) })
  const saleLineId = s.db.prepare('SELECT id FROM sale_lines').pluck().get() as number
  createSaleReturn(s.db, { saleId, businessDate: D, lines: [{ saleLineId, qty: 1 }] })
  const run = (kind: ReportKind) => getReport(s.db, { kind, from: D, to: D })
  for (const kind of Object.keys(REPORTS) as ReportKind[]) run(kind)
  const gross = profitAndLoss(s.db, D, D).grossProfit
  for (const kind of ['sales', 'profitByDay', 'profitByMonth', 'profitByCustomer', 'profitByItem', 'profitByCompany', 'profitByName'] as const) {
    const r = run(kind)
    expect([kind, r.rows.reduce((t, row) => t + Number(row[r.columns.indexOf('Profit')]), 0)]).toEqual([kind, gross])
  }
  const owed = run('receivables').rows[0]!
  expect(owed.slice(1, 5).reduce<number>((t, v) => t + Number(v), 0)).toBe(owed[5])
})

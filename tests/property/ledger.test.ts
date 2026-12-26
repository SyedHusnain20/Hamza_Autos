import fc from 'fast-check'
import { expect, test } from 'vitest'
import { createAdjustment, voidAdjustment } from '../../src/main/services/adjustments'
import { getDay } from '../../src/main/services/daybook'
import { createExpense, voidExpense } from '../../src/main/services/expenses'
import { cashBalance, profitAndLoss } from '../../src/main/services/ledger'
import { createMove, voidMove } from '../../src/main/services/moves'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { DomainError } from '../../src/shared/errors'
import { shop, WALK_IN } from '../helpers/shop'

const DATES = ['2026-12-20', '2026-12-21', '2026-12-22']
const KINDS = ['purchase', 'sale', 'walkIn', 'pay', 'expense', 'adjust', 'saleReturn', 'purchaseReturn', 'move', 'void'] as const
const op = fc.record({
  kind: fc.constantFrom(...KINDS), date: fc.constantFrom(...DATES), method: fc.constantFrom('cash' as const, 'bank' as const, 'wallet' as const),
  qty: fc.integer({ min: 1, max: 4 }), price: fc.integer({ min: 0, max: 30_000 }), pick: fc.nat(20), flag: fc.boolean()
})

test('the day book agrees with its own documents after any sequence', () => {
  fc.assert(fc.property(fc.array(op, { maxLength: 30, size: 'max' }), (ops) => {
    const s = shop()
    const a = s.item('A', 5, 10_000)
    const b = s.item('B')
    const ids = (sql: string) => s.db.prepare(sql).pluck().all() as number[]
    for (const o of ops) {
      const chosen = <T>(list: T[]) => list[o.pick % Math.max(1, list.length)]
      const item = o.flag ? a : b
      try {
        if (o.kind === 'purchase') createPurchase(s.db, { supplierId: s.supplier, businessDate: o.date, method: o.method,
          paidPaisa: o.flag ? o.qty * o.price : 0, lines: [{ itemId: item, qty: o.qty, unitCostPaisa: o.price }] })
        if (o.kind === 'sale' || o.kind === 'walkIn') createSale(s.db, { customerId: o.kind === 'sale' ? s.customer : WALK_IN,
          businessDate: o.date, method: o.method, lines: [{ itemId: item, qty: o.qty, unitPricePaisa: o.price }],
          receivedPaisa: o.kind === 'walkIn' ? o.qty * o.price : (o.pick % 3) * o.price })
        if (o.kind === 'pay') createPayment(s.db, { direction: o.flag ? 'in' : 'out', partyType: o.pick % 2 ? 'customer' : 'supplier',
          partyId: o.pick % 2 ? s.customer : s.supplier, amountPaisa: o.price + 1, method: o.method, businessDate: o.date })
        if (o.kind === 'expense') createExpense(s.db, { categoryId: 1, amountPaisa: o.price + 1, method: o.method, businessDate: o.date })
        if (o.kind === 'adjust') createAdjustment(s.db, { itemId: item, qtyDelta: o.flag ? o.qty : -o.qty, reason: 'count_correction',
          unitCostPaisa: o.price, businessDate: o.date })
        if (o.kind === 'saleReturn') {
          const line = chosen(s.db.prepare('SELECT id, sale_id sale FROM sale_lines').all() as { id: number; sale: number }[])
          if (line) createSaleReturn(s.db, { saleId: line.sale, businessDate: o.date, refundCash: o.flag, lines: [{ saleLineId: line.id, qty: 1 }] })
        }
        if (o.kind === 'purchaseReturn') {
          const line = chosen(s.db.prepare('SELECT id, purchase_id doc FROM purchase_lines').all() as { id: number; doc: number }[])
          if (line) createPurchaseReturn(s.db, { purchaseId: line.doc, businessDate: o.date, lines: [{ purchaseLineId: line.id, qty: 1 }] })
        }
        if (o.kind === 'move') createMove(s.db, { kind: 'transfer', fromMethod: o.method, toMethod: o.method === 'cash' ? 'bank' : 'cash',
          amountPaisa: o.price + 1, businessDate: o.date })
        if (o.kind === 'void') {
          const [table, undo] = ([
            ['sales', (id: number) => voidSale(s.db, { id, reason: 'x', payment: 'keep', businessDate: o.date })],
            ['purchases', (id: number) => voidPurchase(s.db, { id, reason: 'x', payment: 'keep' })],
            ['payments', (id: number) => voidPayment(s.db, { id, reason: 'x' })],
            ['money_moves', (id: number) => voidMove(s.db, { id, reason: 'x' })],
            ['expenses', (id: number) => voidExpense(s.db, { id, reason: 'x' })],
            ['stock_adjustments', (id: number) => voidAdjustment(s.db, { id, reason: 'x' })],
            ['sale_returns', (id: number) => voidSaleReturn(s.db, { id, reason: 'x' })],
            ['purchase_returns', (id: number) => voidPurchaseReturn(s.db, { id, reason: 'x' })]
          ] as const)[o.pick % 8]!
          const id = chosen(ids(`SELECT id FROM ${table}`))
          // A walk-in sale can only be refunded
          const walkIn = table === 'sales' && s.db.prepare('SELECT customer_id FROM sales WHERE id = ?').pluck().get(id) === WALK_IN
          if (id && walkIn) voidSale(s.db, { id, reason: 'x', payment: 'refund' })
          else if (id) undo(id)
        }
      } catch (e) {
        if (!(e instanceof DomainError)) throw e
      }
    }

    // Walk-in void refunds are dated today, so include every date that has money on it
    const dates = [...new Set([...DATES, ...(s.db.prepare('SELECT business_date FROM payments').pluck().all() as string[])])].sort()
    let previous: number[] | undefined
    let net = 0
    for (const date of dates) {
      const d = getDay(s.db, date)
      const total = <T extends { voided: boolean }>(list: T[], value: (r: T) => number, keep: (r: T) => boolean = () => true) =>
        list.filter((r) => !r.voided && keep(r)).reduce((t, r) => t + value(r), 0)
      const paid = (direction: 'in' | 'out', refund: boolean) =>
        total(d.payments, (p) => p.amount, (p) => p.direction === direction && p.refund === refund)
      expect(d.totals).toMatchObject({
        salesCount: total(d.sales, () => 1), sales: total(d.sales, (r) => r.total),
        creditGiven: total(d.sales, (r) => Math.max(0, r.total - r.received)),
        purchases: total(d.purchases, (r) => r.total), expenses: total(d.expenses, (r) => r.amount),
        received: paid('in', false), paidToSuppliers: paid('out', false), customerRefunds: paid('out', true), supplierRefunds: paid('in', true),
        saleReturns: total(d.returns, (r) => r.total, (r) => r.type === 'sale'),
        purchaseReturns: total(d.returns, (r) => r.total, (r) => r.type === 'purchase'),
        stockLoss: 0 - total(d.adjustments, (r) => r.value, (r) => r.qty < 0)
      })
      expect(d.totals.netProfit).toBe(d.totals.grossProfit - d.totals.stockLoss - d.totals.expenses)
      d.cash.forEach((c, i) => {
        expect(c.closing).toBe(c.opening + c.in - c.out)
        expect(c.closing).toBe(cashBalance(s.db, c.method, date))
        if (previous) expect(c.opening).toBe(previous[i])
        expect(c.in).toBe(total(d.payments, (p) => p.amount, (p) => p.direction === 'in' && p.method === c.method)
          + total(d.moves, (m) => m.amountPaisa, (m) => m.to === c.method))
        expect(c.out).toBe(total(d.payments, (p) => p.amount, (p) => p.direction === 'out' && p.method === c.method)
          + total(d.expenses, (e) => e.amount, (e) => e.method === c.method)
          + total(d.moves, (m) => m.amountPaisa, (m) => m.from === c.method))
      })
      previous = d.cash.map((c) => c.closing)
      net += d.totals.netProfit
    }
    expect(net).toBe(profitAndLoss(s.db, '0000-01-01', '9999-12-31').netProfit)
    s.db.close() // 10,000 open databases do not fit in memory
  }), { numRuns: Number(process.env['PROPERTY_RUNS'] ?? 200) })
}, 290_000)

import fc from 'fast-check'
import { expect, test } from 'vitest'
import { createAdjustment, voidAdjustment } from '../../src/main/services/adjustments'
import { createExpense, voidExpense } from '../../src/main/services/expenses'
import { cashBalance, partyBalance } from '../../src/main/services/ledger'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { DomainError } from '../../src/shared/errors'
import { D, WALK_IN, shop } from '../helpers/shop'

const op = fc.record({
  kind: fc.constantFrom('buy', 'buy', 'sell', 'sell', 'saleReturn', 'purchaseReturn', 'adjust', 'pay', 'expense',
    'voidSale', 'voidPurchase', 'voidSaleReturn', 'voidPurchaseReturn', 'voidAdjustment', 'voidPayment', 'voidExpense'),
  item: fc.nat(1), qty: fc.integer({ min: 1, max: 12 }), price: fc.integer({ min: 0, max: 99_999 }),
  pick: fc.nat(), discount: fc.nat(100), paid: fc.boolean(), up: fc.boolean(), walkIn: fc.boolean()
})

test('invariants hold after random sequences', () => {
  fc.assert(fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
    const s = shop()
    const { db } = s
    const items = [s.item('A'), s.item('B')]
    const pick = (table: string, n: number) => {
      const ids = db.prepare(`SELECT id FROM ${table}`).pluck().all() as number[]
      return ids[n % ids.length]
    }
    const lineOf = (table: 'sale' | 'purchase', id: number) =>
      db.prepare(`SELECT id FROM ${table}_lines WHERE ${table}_id = ?`).pluck().get(id) as number

    for (const o of ops) {
      const itemId = items[o.item]!
      const sub = o.qty * o.price
      const total = sub - Math.floor((sub * o.discount) / 100)
      const reason = 'test'
      const payment = o.up ? 'refund' : 'keep'
      try {
        switch (o.kind) {
          case 'buy':
            createPurchase(db, { supplierId: s.supplier, businessDate: D,
              lines: [{ itemId, qty: o.qty, unitCostPaisa: o.price }], paidPaisa: o.paid ? sub : 0 })
            break
          case 'sell':
            createSale(db, { customerId: o.walkIn ? WALK_IN : s.customer, businessDate: D,
              lines: [{ itemId, qty: o.qty, unitPricePaisa: o.price }], discountPaisa: sub - total,
              receivedPaisa: o.walkIn ? total : o.paid ? total + (o.up ? o.price : 0) : 0 })
            break
          case 'adjust':
            createAdjustment(db, { itemId, qtyDelta: o.up ? o.qty : -o.qty, reason: 'other',
              unitCostPaisa: o.up ? o.price : undefined, businessDate: D })
            break
          case 'pay':
            createPayment(db, { direction: o.up ? 'in' : 'out', partyType: o.paid ? 'customer' : 'supplier',
              partyId: o.paid ? s.customer : s.supplier, amountPaisa: o.price + 1, method: 'cash', businessDate: D })
            break
          case 'expense':
            createExpense(db, { categoryId: 1, amountPaisa: o.price + 1, method: 'cash', businessDate: D })
            break
          case 'saleReturn': {
            const id = pick('sales', o.pick)
            if (id !== undefined) createSaleReturn(db, { saleId: id, businessDate: D,
              lines: [{ saleLineId: lineOf('sale', id), qty: o.qty }], refundCash: o.paid })
            break
          }
          case 'purchaseReturn': {
            const id = pick('purchases', o.pick)
            if (id !== undefined) createPurchaseReturn(db, { purchaseId: id, businessDate: D,
              lines: [{ purchaseLineId: lineOf('purchase', id), qty: o.qty }] })
            break
          }
          default: {
            const [table, fn] = ({
              voidSale: ['sales', (id: number) => voidSale(db, { id, reason, payment })],
              voidPurchase: ['purchases', (id: number) => voidPurchase(db, { id, reason, payment })],
              voidSaleReturn: ['sale_returns', (id: number) => voidSaleReturn(db, { id, reason })],
              voidPurchaseReturn: ['purchase_returns', (id: number) => voidPurchaseReturn(db, { id, reason })],
              voidAdjustment: ['stock_adjustments', (id: number) => voidAdjustment(db, { id, reason })],
              voidPayment: ['payments', (id: number) => voidPayment(db, { id, reason })],
              voidExpense: ['expenses', (id: number) => voidExpense(db, { id, reason })]
            } as const)[o.kind]
            const id = pick(table, o.pick)
            if (id !== undefined) fn(id)
          }
        }
      } catch (e) {
        if (!(e instanceof DomainError)) throw e // refusals are fine, anything else is a bug
      }
      expect(verifyData(db)).toEqual([])
    }

    // Balances and cash, recomputed from the documents independently of the ledger queries
    const total = (sql: string) => Number(db.prepare(sql).pluck().get() ?? 0)
    const live = (column: string, table: string, extra = '') =>
      total(`SELECT sum(${column}) FROM ${table} WHERE status = 'posted' ${extra}`)
    const paid = (direction: string, party: string) => live('amount_paisa', 'payments', `AND direction = '${direction}' AND ${party}`)
    const customer = `customer_id = ${s.customer}`
    expect(partyBalance(db, 'customer', s.customer)).toBe(live('total_paisa', 'sales', `AND ${customer}`)
      - total(`SELECT sum(r.total_paisa) FROM sale_returns r JOIN sales x ON x.id = r.sale_id WHERE r.status = 'posted' AND x.${customer}`)
      - paid('in', customer) + paid('out', customer))
    expect(partyBalance(db, 'supplier', s.supplier)).toBe(live('total_paisa', 'purchases') - live('total_paisa', 'purchase_returns')
      - paid('out', 'supplier_id IS NOT NULL') + paid('in', 'supplier_id IS NOT NULL'))
    expect(cashBalance(db, 'cash')).toBe(paid('in', '1') - paid('out', '1') - live('amount_paisa', 'expenses'))
    db.close()
  }), { numRuns: Number(process.env['PROPERTY_RUNS'] ?? 300) })
}, 290_000)

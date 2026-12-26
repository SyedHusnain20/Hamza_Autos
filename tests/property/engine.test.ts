import fc from 'fast-check'
import { expect, test } from 'vitest'
import { createAdjustment, voidAdjustment } from '../../src/main/services/adjustments'
import { createExpense, voidExpense } from '../../src/main/services/expenses'
import { createMove, voidMove } from '../../src/main/services/moves'
import { cashBalance, partyBalance } from '../../src/main/services/ledger'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { DomainError } from '../../src/shared/errors'
import { D, WALK_IN, shop } from '../helpers/shop'

const op = fc.record({
  kind: fc.constantFrom('buy', 'buy', 'sell', 'sell', 'saleReturn', 'purchaseReturn', 'adjust', 'pay', 'expense', 'move', 'returnThenVoid',
    'voidMove', 'voidSale', 'voidPurchase', 'voidSaleReturn', 'voidPurchaseReturn', 'voidAdjustment', 'voidPayment', 'voidExpense'),
  item: fc.nat(1), qty: fc.integer({ min: 1, max: 12 }), price: fc.integer({ min: 0, max: 99_999 }),
  pick: fc.nat(), discount: fc.nat(100), paid: fc.boolean(), up: fc.boolean(), walkIn: fc.boolean(), two: fc.boolean(), qty2: fc.integer({ min: 1, max: 6 })
})

test('invariants hold after random sequences', () => {
  fc.assert(fc.property(fc.array(op, { maxLength: 40, size: 'max' }), (ops) => {
    const s = shop()
    const { db } = s
    const items = [s.item('A', 8, 10_000), s.item('B', 8, 25_000)]
    const pick = (table: string, n: number) => {
      const ids = db.prepare(`SELECT id FROM ${table}`).pluck().all() as number[]
      return ids[n % ids.length]
    }
    const linesOf = (table: 'sale' | 'purchase', id: number) =>
      db.prepare(`SELECT id FROM ${table}_lines WHERE ${table}_id = ?`).pluck().all(id) as number[]
    const within = (table: 'sale' | 'purchase', line: number, qty: number) => {
      const left = db.prepare(`SELECT qty - returned_qty FROM ${table}_lines WHERE id = ?`).pluck().get(line) as number
      return left ? 1 + ((qty - 1) % left) : 1
    }
    // Everything a return and its void must leave untouched. Archived flags are left out: restoring is intended.
    const state = () => [
      db.prepare('SELECT qty_on_hand, stock_value_paisa FROM items ORDER BY id').all(),
      db.prepare('SELECT returned_qty, returned_cogs_paisa FROM sale_lines ORDER BY id').all(),
      db.prepare('SELECT returned_qty FROM purchase_lines ORDER BY id').all(),
      partyBalance(db, 'customer', s.customer), partyBalance(db, 'supplier', s.supplier), cashBalance(db, 'cash')
    ]
    const giveBack = (id: number, qty: number, qty2: number, refundCash: boolean, two: boolean) => {
      const chosen = linesOf('sale', id).slice(0, two ? 2 : 1).map((saleLineId, i) => ({ saleLineId, qty: within('sale', saleLineId, i ? qty2 : qty) }))
      const before = partyBalance(db, 'customer', s.customer)
      const ret = createSaleReturn(db, { saleId: id, businessDate: D, lines: chosen, refundCash })
      const r = db.prepare(`SELECT r.total_paisa total, x.customer_id customer, coalesce((SELECT sum(amount_paisa)
        FROM payments WHERE sale_return_id = r.id), 0) refund FROM sale_returns r JOIN sales x ON x.id = r.sale_id
        WHERE r.id = ?`).get(ret) as { total: number; customer: number; refund: number }
      // Walk-in gets it all back; a named customer never more than the advance left by the return
      if (r.customer === WALK_IN) expect(r.refund).toBe(r.total)
      else expect(r.refund).toBe(refundCash ? Math.min(r.total, Math.max(0, r.total - before)) : 0)
      return ret
    }

    for (const o of ops) {
      const itemId = items[o.item]!
      const other = items[1 - o.item]!
      const sub = o.qty * o.price + (o.two ? o.qty2 * o.price : 0)
      const total = sub - Math.floor((sub * o.discount) / 100)
      const reason = 'test'
      const payment = o.up ? 'refund' : 'keep'
      try {
        switch (o.kind) {
          case 'buy':
            createPurchase(db, { supplierId: s.supplier, businessDate: D,
              lines: [{ itemId, qty: o.qty, unitCostPaisa: o.price },
                ...(o.two ? [{ itemId: other, qty: o.qty2, unitCostPaisa: o.price }] : [])], paidPaisa: o.paid ? sub : 0 })
            break
          case 'sell':
            createSale(db, { customerId: o.walkIn ? WALK_IN : s.customer, businessDate: D,
              lines: [{ itemId, qty: o.qty, unitPricePaisa: o.price },
                ...(o.two ? [{ itemId: other, qty: o.qty2, unitPricePaisa: o.price }] : [])], discountPaisa: sub - total,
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
            if (id !== undefined) giveBack(id, o.qty, o.qty2, o.paid, o.two)
            break
          }
          case 'purchaseReturn': {
            const id = pick('purchases', o.pick)
            if (id !== undefined) createPurchaseReturn(db, { purchaseId: id, businessDate: D,
              lines: linesOf('purchase', id).slice(0, o.two ? 2 : 1).map((purchaseLineId, i) => ({ purchaseLineId, qty: within('purchase', purchaseLineId, i ? o.qty2 : o.qty) })) })
            break
          }
          case 'returnThenVoid': {
            const id = pick(o.up ? 'sales' : 'purchases', o.pick)
            if (id === undefined) break
            const before = state()
            if (o.up) voidSaleReturn(db, { id: giveBack(id, o.qty, o.qty2, o.paid, o.two), reason })
            else voidPurchaseReturn(db, { id: createPurchaseReturn(db, { purchaseId: id, businessDate: D,
              lines: [{ purchaseLineId: linesOf('purchase', id)[0]!, qty: within('purchase', linesOf('purchase', id)[0]!, o.qty) }] }), reason })
            expect(state()).toEqual(before)
            break
          }
          case 'move':
            createMove(db, o.up ? { kind: 'owner_added', toMethod: 'cash', amountPaisa: o.price + 1, businessDate: D }
              : o.paid ? { kind: 'owner_took', fromMethod: 'cash', amountPaisa: o.price + 1, businessDate: D }
                : { kind: 'transfer', fromMethod: 'cash', toMethod: 'bank', amountPaisa: o.price + 1, businessDate: D })
            break
          default: {
            const [table, fn] = ({
              voidSale: ['sales', (id: number) => voidSale(db, { id, reason, payment })],
              voidPurchase: ['purchases', (id: number) => voidPurchase(db, { id, reason, payment })],
              voidSaleReturn: ['sale_returns', (id: number) => voidSaleReturn(db, { id, reason })],
              voidPurchaseReturn: ['purchase_returns', (id: number) => voidPurchaseReturn(db, { id, reason })],
              voidAdjustment: ['stock_adjustments', (id: number) => voidAdjustment(db, { id, reason })],
              voidPayment: ['payments', (id: number) => voidPayment(db, { id, reason })],
              voidMove: ['money_moves', (id: number) => voidMove(db, { id, reason })],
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
    expect(cashBalance(db, 'cash')).toBe(paid('in', '1') - paid('out', '1') - live('amount_paisa', 'expenses')
      + live('amount_paisa', 'money_moves', `AND to_method = 'cash'`) - live('amount_paisa', 'money_moves', `AND from_method = 'cash'`))
    db.close()
  }), { numRuns: Number(process.env['PROPERTY_RUNS'] ?? 300) })
}, 290_000)

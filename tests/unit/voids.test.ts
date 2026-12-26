import { expect, test } from 'vitest'
import { createAdjustment, voidAdjustment } from '../../src/main/services/adjustments'
import { partyBalance, profitAndLoss } from '../../src/main/services/ledger'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { D, WALK_IN, rs, shop } from '../helpers/shop'

type Shop = ReturnType<typeof shop>
const code = (c: string) => expect.objectContaining({ code: c })
const buy = (s: Shop, itemId: number, qty: number, cost: number, paid = 0) => createPurchase(s.db,
  { supplierId: s.supplier, businessDate: D, lines: [{ itemId, qty, unitCostPaisa: rs(cost) }], paidPaisa: rs(paid) })
const sell = (s: Shop, itemId: number, qty: number, price: number, received = 0, customerId = s.customer) => createSale(s.db,
  { customerId, businessDate: D, lines: [{ itemId, qty, unitPricePaisa: rs(price) }], receivedPaisa: rs(received) })
const line = (s: Shop, table: 'sale' | 'purchase', id: number) =>
  s.db.prepare(`SELECT id FROM ${table}_lines WHERE ${table}_id = ?`).pluck().get(id) as number

/** Money received less money paid out, from the payment rows. */
const netMoney = (s: ReturnType<typeof shop>) => Number(s.db.prepare(
  `SELECT coalesce(sum(CASE direction WHEN 'in' THEN amount_paisa ELSE -amount_paisa END), 0) FROM payments WHERE status = 'posted'`).pluck().get())

test('mistyped purchase after a sale: no correction is booked, profit keeps the old cost', () => {
  const s = shop(), a = s.item('A')
  buy(s, a, 10, 100)
  const wrong = buy(s, a, 10, 1000)
  sell(s, a, 10, 600)
  voidPurchase(s.db, { id: wrong, reason: 'typo' })
  expect(s.stock(a)).toEqual({ q: 0, v: 0 })
  buy(s, a, 10, 100)
  expect(s.stock(a)).toEqual({ q: 10, v: rs(1000) })
  expect(profitAndLoss(s.db, D, D)).toMatchObject({ cogs: rs(5500), netProfit: rs(500) })
  expect(verifyData(s.db)).toEqual([])
})

test('value stops at zero while pieces remain', () => {
  const s = shop(), a = s.item('A')
  buy(s, a, 10, 100)
  const wrong = buy(s, a, 10, 1000)
  sell(s, a, 5, 600)
  voidPurchase(s.db, { id: wrong, reason: 'typo' })
  expect(s.stock(a)).toEqual({ q: 5, v: 0 })
})

test('purchase void and return are refused once the pieces are sold', () => {
  const s = shop(), a = s.item('A')
  const p = buy(s, a, 10, 100)
  sell(s, a, 8, 150)
  expect(() => voidPurchase(s.db, { id: p, reason: 'x' })).toThrow(code('VOID_WOULD_GO_NEGATIVE'))
  expect(() => createPurchaseReturn(s.db, { purchaseId: p, businessDate: D, lines: [{ purchaseLineId: line(s, 'purchase', p), qty: 3 }] }))
    .toThrow(code('VOID_WOULD_GO_NEGATIVE'))
})

test('purchase return credits the supplier and can be voided', () => {
  const s = shop(), a = s.item('A')
  const p = buy(s, a, 10, 100)
  const r = createPurchaseReturn(s.db, { purchaseId: p, businessDate: D, lines: [{ purchaseLineId: line(s, 'purchase', p), qty: 4 }] })
  expect(partyBalance(s.db, 'supplier', s.supplier)).toBe(rs(600))
  expect(() => voidPurchase(s.db, { id: p, reason: 'x' })).toThrow(code('PURCHASE_HAS_RETURNS'))
  voidPurchaseReturn(s.db, { id: r, reason: 'x' })
  expect(s.stock(a)).toEqual({ q: 10, v: rs(1000) })
  expect(partyBalance(s.db, 'supplier', s.supplier)).toBe(rs(1000))
})

test('voiding a sale return is refused if the pieces were sold again', () => {
  const s = shop(), a = s.item('A', 5, rs(100))
  const sale = sell(s, a, 5, 150)
  const r = createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: line(s, 'sale', sale), qty: 2 }] })
  const again = sell(s, a, 1, 150)
  expect(() => voidSaleReturn(s.db, { id: r, reason: 'x' })).toThrow(code('VOID_WOULD_GO_NEGATIVE'))
  voidSale(s.db, { id: again, reason: 'x' })
  voidSaleReturn(s.db, { id: r, reason: 'x' })
  expect(s.stock(a)).toEqual({ q: 0, v: 0 })
  expect(verifyData(s.db)).toEqual([])
})

test('paid sale: asks, then refunds or keeps as advance', () => {
  const s = shop(), a = s.item('A', 10, rs(100))
  const first = sell(s, a, 1, 150, 150)
  expect(() => voidSale(s.db, { id: first, reason: 'x' })).toThrow(code('SALE_HAS_PAYMENT'))
  voidSale(s.db, { id: first, reason: 'x', payment: 'keep' })
  expect(partyBalance(s.db, 'customer', s.customer)).toBe(rs(-150))
  const second = sell(s, a, 1, 200, 200)
  voidSale(s.db, { id: second, reason: 'x', payment: 'refund' })
  expect(partyBalance(s.db, 'customer', s.customer)).toBe(rs(-150))
  expect(netMoney(s)).toBe(rs(150))
})

test('walk-in: refund only, and a voided return takes its refund with it', () => {
  const s = shop(), a = s.item('A', 10, rs(100))
  const sale = sell(s, a, 2, 150, 300, WALK_IN)
  const r = createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: line(s, 'sale', sale), qty: 1 }] })
  voidSaleReturn(s.db, { id: r, reason: 'x' })
  expect(netMoney(s)).toBe(rs(300))
  expect(() => voidSale(s.db, { id: sale, reason: 'x', payment: 'keep' })).toThrow(code('WALK_IN_NO_PAYMENT'))
  voidSale(s.db, { id: sale, reason: 'x' })
  expect(netMoney(s)).toBe(0)
  expect(verifyData(s.db)).toEqual([])
})

test('voiding an adjustment removes its stock loss', () => {
  const s = shop(), a = s.item('A', 10, rs(100))
  const loss = createAdjustment(s.db, { itemId: a, qtyDelta: -3, reason: 'lost', businessDate: D })
  voidAdjustment(s.db, { id: loss, reason: 'found' })
  expect(s.stock(a)).toEqual({ q: 10, v: rs(1000) })
  expect(profitAndLoss(s.db, D, D).stockLoss).toBe(0)
  expect(() => voidAdjustment(s.db, { id: loss, reason: 'x' })).toThrow(code('ALREADY_VOIDED'))
})

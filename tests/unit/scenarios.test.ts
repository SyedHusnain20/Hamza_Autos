import { describe, expect, test } from 'vitest'
import { createAdjustment } from '../../src/main/services/adjustments'
import { createExpense } from '../../src/main/services/expenses'
import { partyBalance, profitAndLoss, statement } from '../../src/main/services/ledger'
import { createItem, createParty } from '../../src/main/services/masters'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase } from '../../src/main/services/purchases'
import { createSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { D, WALK_IN, rs, shop } from '../helpers/shop'

const buy = (s: ReturnType<typeof shop>, itemId: number, qty: number, cost: number, paid = 0) =>
  createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId, qty, unitCostPaisa: rs(cost) }], paidPaisa: rs(paid) })
const sell = (s: ReturnType<typeof shop>, itemId: number, qty: number, price: number, o: { customerId?: number; discount?: number; received?: number } = {}) =>
  createSale(s.db, { customerId: o.customerId ?? s.customer, businessDate: D, lines: [{ itemId, qty, unitPricePaisa: rs(price) }],
    discountPaisa: rs(o.discount ?? 0), receivedPaisa: rs(o.received ?? 0) })
const lineOf = (s: ReturnType<typeof shop>, saleId: number) =>
  s.db.prepare('SELECT id FROM sale_lines WHERE sale_id = ?').pluck().get(saleId) as number
const giveBack = (s: ReturnType<typeof shop>, saleId: number, qty: number) =>
  createSaleReturn(s.db, { saleId, businessDate: D, lines: [{ saleLineId: lineOf(s, saleId), qty }] })

describe('acceptance scenarios', () => {
  test('1: buy 10 at 100, sell 3 at 150', () => {
    const s = shop(), a = s.item('A')
    buy(s, a, 10, 100); sell(s, a, 3, 150)
    expect(s.stock(a)).toEqual({ q: 7, v: rs(700) })
    expect(profitAndLoss(s.db, D, D).grossProfit).toBe(rs(150))
  })
  test('2, 3, 4: worked example 4.4', () => {
    const s = shop(), a = s.item('A')
    buy(s, a, 10, 100); buy(s, a, 10, 120)
    const sale = sell(s, a, 5, 150)
    expect(s.stock(a)).toEqual({ q: 15, v: rs(1650) })
    expect(profitAndLoss(s.db, D, D).grossProfit).toBe(rs(200))
    giveBack(s, sale, 2)
    expect(s.stock(a)).toEqual({ q: 17, v: rs(1870) })
    expect(profitAndLoss(s.db, D, D).grossProfit).toBe(rs(120))
    expect(() => sell(s, a, 18, 150)).toThrow(expect.objectContaining({ code: 'OUT_OF_STOCK' }))
    expect(s.stock(a)).toEqual({ q: 17, v: rs(1870) })
    expect(verifyData(s.db)).toEqual([])
  })
  test('5: owes 5,000, buys 2,000, pays 500', () => {
    const s = shop(), a = s.item('A', 10, rs(100))
    const c = createParty(s.db, 'customers', { name: 'Bilal', openingBalancePaisa: rs(5000) })
    sell(s, a, 2, 1000, { customerId: c, received: 500 })
    expect(partyBalance(s.db, 'customer', c)).toBe(rs(6500))
    expect(statement(s.db, 'customer', c).rows.map((r) => r.balance)).toEqual([rs(7000), rs(6500)])
  })
  test('6: supplier khata', () => {
    const s = shop(), a = s.item('A')
    buy(s, a, 12, 1000, 4000)
    expect(partyBalance(s.db, 'supplier', s.supplier)).toBe(rs(8000))
    createPayment(s.db, { direction: 'out', partyType: 'supplier', partyId: s.supplier, amountPaisa: rs(3000), method: 'cash', businessDate: D })
    expect(partyBalance(s.db, 'supplier', s.supplier)).toBe(rs(5000))
    // Buying and paying are not losses
    expect(profitAndLoss(s.db, D, D)).toMatchObject({ grossProfit: 0, netProfit: 0 })
  })
  test('7: discounted bill returns what was actually paid', () => {
    const s = shop(), a = s.item('A', 10, rs(100))
    const sale = sell(s, a, 4, 250, { discount: 100 })
    giveBack(s, sale, 1)
    expect(partyBalance(s.db, 'customer', s.customer)).toBe(rs(900 - 225))
  })
  test('8: walk-in must pay in full, and nothing is saved or numbered', () => {
    const s = shop(), a = s.item('A', 10, rs(100))
    expect(() => sell(s, a, 3, 200, { customerId: WALK_IN, received: 500 })).toThrow(expect.objectContaining({ code: 'WALK_IN_MUST_PAY' }))
    expect(s.stock(a).q).toBe(10)
    const ok = sell(s, a, 3, 200, { customerId: WALK_IN, received: 600 })
    expect(s.db.prepare('SELECT doc_no FROM sales WHERE id = ?').pluck().get(ok)).toBe('SL-000001')
    giveBack(s, ok, 1)
    // Sold 3 at 200 costing 100, one came back: profit on the 2 kept
    expect(profitAndLoss(s.db, D, D)).toMatchObject({ grossProfit: rs(200) })
    expect(partyBalance(s.db, 'customer', WALK_IN)).toBe(0)
  })
  test('9: net profit subtracts stock loss and expenses', () => {
    const s = shop(), a = s.item('A', 21, rs(100))
    sell(s, a, 20, 150)
    createExpense(s.db, { categoryId: 1, amountPaisa: rs(300), method: 'cash', businessDate: D })
    createAdjustment(s.db, { itemId: a, qtyDelta: -1, reason: 'damaged', businessDate: D })
    expect(profitAndLoss(s.db, D, D)).toMatchObject({ grossProfit: rs(1000), stockLoss: rs(100), netProfit: rs(600) })
  })
  test('10: voiding an unpaid credit sale restores stock and balance', () => {
    const s = shop(), a = s.item('A', 10, rs(100))
    const sale = sell(s, a, 3, 150)
    voidSale(s.db, { id: sale, reason: 'mistake' })
    expect(s.stock(a)).toEqual({ q: 10, v: rs(1000) })
    expect(partyBalance(s.db, 'customer', s.customer)).toBe(0)
    expect(() => voidSale(s.db, { id: sale, reason: 'again' })).toThrow(expect.objectContaining({ code: 'ALREADY_VOIDED' }))
    expect(verifyData(s.db)).toEqual([])
  })
})

describe('rounding and error codes', () => {
  test('selling the last piece absorbs the remainder', () => {
    const s = shop(), a = s.item('A')
    createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId: a, qty: 1, unitCostPaisa: 100 }, { itemId: a, qty: 2, unitCostPaisa: 0 }] })
    for (let i = 0; i < 3; i++) sell(s, a, 1, 10)
    expect(s.stock(a)).toEqual({ q: 0, v: 0 })
    expect(profitAndLoss(s.db, D, D).cogs).toBe(100)
  })
  test('piece-by-piece returns add up to exactly the bill and its cost', () => {
    const s = shop(), a = s.item('A', 3, 1)
    const sale = createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: a, qty: 3, unitPricePaisa: 100 }], discountPaisa: 100 })
    for (let i = 0; i < 3; i++) giveBack(s, sale, 1)
    expect(partyBalance(s.db, 'customer', s.customer)).toBe(0)
    expect(s.stock(a)).toEqual({ q: 3, v: 3 })
    expect(() => giveBack(s, sale, 1)).toThrow(expect.objectContaining({ code: 'RETURN_TOO_MANY' }))
  })
  test('refusals', () => {
    const s = shop(), a = s.item('A', 5, rs(10))
    const code = (c: string) => expect.objectContaining({ code: c })
    expect(() => s.item('a')).toThrow(code('ITEM_DUPLICATE'))
    expect(() => createItem(s.db, { nameId: s.nameId, companyId: s.companyId, code: 'B', warehouseIds: [] })).toThrow()
    expect(() => sell(s, a, 1, 10, { discount: 11 })).toThrow(code('DISCOUNT_TOO_LARGE'))
    const paid = sell(s, a, 1, 10, { received: 10 })
    expect(() => voidSale(s.db, { id: paid, reason: 'x' })).toThrow(code('SALE_HAS_PAYMENT'))
    giveBack(s, paid, 1)
    expect(() => voidSale(s.db, { id: paid, reason: 'x' })).toThrow(code('SALE_HAS_RETURNS'))
    const empty = s.item('E')
    expect(() => createAdjustment(s.db, { itemId: empty, qtyDelta: 1, reason: 'other', businessDate: D })).toThrow(code('UNIT_COST_REQUIRED'))
    expect(() => createPayment(s.db, { direction: 'in', partyType: 'customer', partyId: WALK_IN, amountPaisa: 1, method: 'cash', businessDate: D })).toThrow(code('WALK_IN_NO_PAYMENT'))
    const payment = createPayment(s.db, { direction: 'in', partyType: 'customer', partyId: s.customer, amountPaisa: 500, method: 'bank', businessDate: D })
    voidPayment(s.db, { id: payment, reason: 'x' })
    expect(() => voidPayment(s.db, { id: payment, reason: 'x' })).toThrow(code('ALREADY_VOIDED'))
  })
})

test('voiding a wrong sale and re-entering it matches entering it correctly', () => {
  const final = (mistake: boolean) => {
    const s = shop(), a = s.item('A')
    buy(s, a, 10, 100); buy(s, a, 3, 137)
    if (mistake) voidSale(s.db, { id: sell(s, a, 9, 150), reason: 'wrong quantity' })
    sell(s, a, 4, 150)
    return { stock: s.stock(a), owed: partyBalance(s.db, 'customer', s.customer), pl: profitAndLoss(s.db, D, D) }
  }
  expect(final(true)).toEqual(final(false))
})

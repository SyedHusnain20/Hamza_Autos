import { expect, test } from 'vitest'
import { createAdjustment, listAdjustments, voidAdjustment } from '../../src/main/services/adjustments'
import { itemMovements, archiveItem } from '../../src/main/services/items'
import { partyBalance, profitAndLoss } from '../../src/main/services/ledger'
import { archiveParty } from '../../src/main/services/parties'
import { createPurchase, getPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, previewSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, getSale, listSales, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { D, rs, shop, WALK_IN } from '../helpers/shop'

type Shop = ReturnType<typeof shop>
const code = (c: string) => expect.objectContaining({ code: c })
const sell = (s: Shop, itemId: number, qty: number, price: number, received = 0, customerId = s.customer, discount = 0) => {
  const id = createSale(s.db, { customerId, businessDate: D, receivedPaisa: rs(received), discountPaisa: rs(discount),
    lines: [{ itemId, qty, unitPricePaisa: rs(price) }] })
  return { id, line: getSale(s.db, id).lines[0]!.id }
}
const back = (s: Shop, sale: { id: number; line: number }, qty: number, refundCash = false) =>
  createSaleReturn(s.db, { saleId: sale.id, businessDate: D, refundCash, lines: [{ saleLineId: sale.line, qty }] })
const paidOut = (s: Shop) => Number(s.db.prepare(`SELECT coalesce(sum(amount_paisa), 0) FROM payments WHERE direction = 'out' AND status = 'posted'`).pluck().get())
const balance = (s: Shop) => partyBalance(s.db, 'customer', s.customer)

test('worked example step 4: return 2 gives back 300 and the sale profit becomes 120', () => {
  const s = shop()
  const a = s.item('A')
  const buy = (cost: number) => createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId: a, qty: 10, unitCostPaisa: rs(cost) }] })
  buy(100); buy(120)
  const sale = sell(s, a, 5, 150, 750, WALK_IN)
  back(s, sale, 2)
  expect(paidOut(s)).toBe(rs(300))
  expect(s.stock(a)).toEqual({ q: 17, v: rs(1870) })
  expect(getSale(s.db, sale.id)).toMatchObject({ profitPaisa: rs(120), returnedQty: 2 })
  expect(listSales(s.db, { text: '' })[0]).toMatchObject({ profitPaisa: rs(120), returnedQty: 2 })
})

test('an unpaid credit sale gets no cash back, only a smaller balance', () => {
  const s = shop()
  const sale = sell(s, s.item('A', 5, rs(100)), 2, 150)
  back(s, sale, 1)
  back(s, sale, 1, true)
  expect(paidOut(s)).toBe(0)
  expect(balance(s)).toBe(0)
})

test('cash back is limited to the advance held after the return, and the preview saves nothing', () => {
  const s = shop()
  const a = s.item('A', 5, rs(100))
  const sale = sell(s, a, 2, 150, 100) // owes 200
  const input = { saleId: sale.id, businessDate: D, refundCash: true, lines: [{ saleLineId: sale.line, qty: 2 }] }
  expect(previewSaleReturn(s.db, input)).toEqual({ totalPaisa: rs(300), refundPaisa: rs(100) })
  expect(s.stock(a).q).toBe(3)
  expect(balance(s)).toBe(rs(200))
  createSaleReturn(s.db, input)
  expect(paidOut(s)).toBe(rs(100))
  expect(balance(s)).toBe(0)
  expect(getSale(s.db, sale.id).returns[0]).toMatchObject({ docNo: 'SR-000001', refundPaisa: rs(100), voided: false })
})

test('a discounted bill shares the discount, and return then void gives back the exact state', () => {
  const s = shop()
  const a = s.item('A', 10, rs(100))
  const sale = sell(s, a, 4, 250, 900, s.customer, 100)
  const snapshot = () => [s.stock(a), balance(s), paidOut(s), getSale(s.db, sale.id).lines, profitAndLoss(s.db, D, D)]
  const before = snapshot()
  const id = back(s, sale, 1, true)
  expect(paidOut(s)).toBe(rs(225))
  expect(() => voidSale(s.db, { id: sale.id, reason: 'x', payment: 'keep' })).toThrow(code('SALE_HAS_RETURNS'))
  voidSaleReturn(s.db, { id, reason: 'x' })
  expect(snapshot()).toEqual(before)
  expect(() => back(s, sale, 5)).toThrow(code('RETURN_TOO_MANY'))
  expect(verifyData(s.db)).toEqual([])
})

test('a return cannot be dated before its bill', () => {
  const s = shop()
  const a = s.item('A')
  const purchase = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId: a, qty: 2, unitCostPaisa: 1 }] })
  const sale = sell(s, a, 1, 10)
  expect(() => createSaleReturn(s.db, { saleId: sale.id, businessDate: '2026-12-23', lines: [{ saleLineId: sale.line, qty: 1 }] }))
    .toThrow(code('RETURN_BEFORE_BILL'))
  expect(() => createPurchaseReturn(s.db, { purchaseId: purchase, businessDate: '2026-12-23',
    lines: [{ purchaseLineId: getPurchase(s.db, purchase).lines[0]!.id, qty: 1 }] })).toThrow(code('RETURN_BEFORE_BILL'))
})

test('returns and their voids bring archived items, customers and suppliers back into view', () => {
  const s = shop()
  const a = s.item('A')
  const purchase = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, paidPaisa: rs(200), lines: [{ itemId: a, qty: 2, unitCostPaisa: rs(100) }] })
  const sale = sell(s, a, 2, 150, 300)
  const archived = (table: string, id: number) => s.db.prepare(`SELECT archived FROM ${table} WHERE id = ?`).pluck().get(id)
  archiveItem(s.db, a, true)
  archiveParty(s.db, 'customer', s.customer, true)
  back(s, sale, 2)
  expect([archived('items', a), archived('customers', s.customer)]).toEqual([0, 0])

  archiveParty(s.db, 'supplier', s.supplier, true)
  const ret = createPurchaseReturn(s.db, { purchaseId: purchase, businessDate: D,
    lines: [{ purchaseLineId: getPurchase(s.db, purchase).lines[0]!.id, qty: 2 }] })
  expect(archived('suppliers', s.supplier)).toBe(0)
  expect(getPurchase(s.db, purchase).returns[0]).toMatchObject({ docNo: 'PR-000001', totalPaisa: rs(200) })
  archiveItem(s.db, a, true)
  voidPurchaseReturn(s.db, { id: ret, reason: 'x' })
  expect(archived('items', a)).toBe(0)
  expect(s.stock(a)).toEqual({ q: 2, v: rs(200) })
})

test('adjustments can be listed, filtered and voided, and history names the reason', () => {
  const s = shop()
  const a = s.item('A', 10, rs(100))
  const damaged = createAdjustment(s.db, { itemId: a, qtyDelta: -2, reason: 'damaged', businessDate: D, note: 'wet' })
  createAdjustment(s.db, { itemId: a, qtyDelta: -1, reason: 'opening_mistake', businessDate: D })
  expect(profitAndLoss(s.db, D, D).stockLoss).toBe(rs(200))
  expect(listAdjustments(s.db, { text: '', reason: 'damaged' })).toMatchObject([{ docNo: 'AD-000001', qty: -2, note: 'wet', voided: false }])
  expect(listAdjustments(s.db, { text: 'wet' })).toHaveLength(1)
  expect(itemMovements(s.db, a)[0]!.reason).toBe('opening_mistake')
  voidAdjustment(s.db, { id: damaged, reason: 'x' })
  expect(profitAndLoss(s.db, D, D).stockLoss).toBe(0)
  expect(listAdjustments(s.db, { text: '', reason: 'damaged' })[0]!.voided).toBe(true)
})

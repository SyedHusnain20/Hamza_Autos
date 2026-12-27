import { afterEach, expect, test, vi } from 'vitest'
import { createAdjustment } from '../../src/main/services/adjustments'
import { getDashboard, getDay } from '../../src/main/services/daybook'
import {
  createCategory, createExpense, listCategories, listExpenses, renameCategory, voidExpense
} from '../../src/main/services/expenses'
import { profitAndLoss } from '../../src/main/services/ledger'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn } from '../../src/main/services/returns'
import { createSale, getSale, voidSale } from '../../src/main/services/sales'
import { readSettings, saveSettings, setSetting } from '../../src/main/services/settings'
import { D, rs, shop, WALK_IN } from '../helpers/shop'

// The date rules compare with today, so the clock is fixed
const at = (date: string) => vi.setSystemTime(new Date(`${date}T07:00:00Z`))
const BEFORE = '2026-12-23'
const NEXT = '2026-12-25'

function open(goLive = '2026-12-01') {
  vi.useFakeTimers({ toFake: ['Date'] })
  at(NEXT)
  const s = shop()
  setSetting(s.db, 'go_live_date', goLive)
  return s
}
afterEach(() => { vi.useRealTimers() })

const pay = (s: ReturnType<typeof open>, direction: 'in' | 'out', partyType: 'customer' | 'supplier', amount: number,
  method: 'cash' | 'bank' | 'wallet' = 'cash', date = D) =>
  createPayment(s.db, { direction, partyType, partyId: partyType === 'customer' ? s.customer : s.supplier, amountPaisa: rs(amount), method, businessDate: date })
const spend = (s: ReturnType<typeof open>, amount: number, date = D, method: 'cash' | 'bank' = 'cash') =>
  createExpense(s.db, { categoryId: 1, amountPaisa: rs(amount), method, businessDate: date })
const audits = (s: ReturnType<typeof open>) =>
  s.db.prepare('SELECT action, entity, details FROM audit_log ORDER BY id').all() as { action: string; entity: string; details: string }[]

test('buying 100,000 of stock is not a loss: selling pieces that cost 4,000 for 5,000 is 1,000 profit', () => {
  const s = open()
  const a = s.item('A')
  createPurchase(s.db, { supplierId: s.supplier, businessDate: D, paidPaisa: rs(60_000), lines: [{ itemId: a, qty: 100, unitCostPaisa: rs(1000) }] })
  createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: a, qty: 4, unitPricePaisa: rs(1250) }] })
  const profit = () => profitAndLoss(s.db, D, D)
  expect(profit()).toMatchObject({ sales: rs(5000), cogs: rs(4000), grossProfit: rs(1000), netProfit: rs(1000) })
  // Money moving either way changes what is owed, never the profit
  pay(s, 'in', 'customer', 3000)
  pay(s, 'out', 'supplier', 20_000)
  expect(profit()).toMatchObject({ grossProfit: rs(1000), netProfit: rs(1000) })
  expect(getDay(s.db, D).totals).toMatchObject({ purchases: rs(100_000), received: rs(3000), paidToSuppliers: rs(80_000) })
})

test('a day with every kind of entry adds up', () => {
  const s = open()
  const a = s.item('A', 10, rs(100))
  const purchase = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, paidPaisa: rs(400), method: 'bank',
    lines: [{ itemId: a, qty: 10, unitCostPaisa: rs(100) }] })
  createSale(s.db, { customerId: s.customer, businessDate: D, receivedPaisa: rs(100),
    lines: [{ itemId: a, qty: 4, unitPricePaisa: rs(250) }], discountPaisa: rs(100) })
  const walkIn = createSale(s.db, { customerId: WALK_IN, businessDate: D, receivedPaisa: rs(300), method: 'wallet',
    lines: [{ itemId: a, qty: 2, unitPricePaisa: rs(150) }] })
  // Paid above the bill: the extra must not reduce credit given on the other bill
  createSale(s.db, { customerId: s.customer, businessDate: D, receivedPaisa: rs(500), lines: [{ itemId: a, qty: 1, unitPricePaisa: rs(150) }] })
  createSaleReturn(s.db, { saleId: walkIn, businessDate: D, lines: [{ saleLineId: getSale(s.db, walkIn).lines[0]!.id, qty: 1 }] })
  const line = s.db.prepare('SELECT id FROM purchase_lines WHERE purchase_id = ?').pluck().get(purchase) as number
  createPurchaseReturn(s.db, { purchaseId: purchase, businessDate: D, lines: [{ purchaseLineId: line, qty: 2 }] })
  createAdjustment(s.db, { itemId: a, qtyDelta: -1, reason: 'damaged', businessDate: D })
  spend(s, 50)

  const day = getDay(s.db, D)
  expect(day.totals).toEqual({
    counterSales: rs(300), khataSales: rs(1050), sales: rs(1350), saleReturns: rs(150), netSales: rs(1200), cogs: rs(600), grossProfit: rs(600),
    stockLoss: rs(100), expenses: rs(50), netProfit: rs(450), received: rs(900),
    purchases: rs(1000), paidToSuppliers: rs(400), customerRefunds: rs(150), supplierRefunds: 0, purchaseReturns: rs(200)
  })
  expect([day.sales.length, day.purchases.length, day.payments.length, day.expenses.length, day.returns.length, day.adjustments.length])
    .toEqual([3, 1, 5, 1, 2, 1])
  expect(day.sales[0]).toMatchObject({ walkIn: false, items: 'Bearing - NSK - A', qty: 4, total: rs(900), profit: rs(500), voided: false })
  expect(day.sales.map((r) => r.walkIn)).toEqual([false, true, false])
  expect(day.purchases[0]).toMatchObject({ items: 'Bearing - NSK - A', qty: 10, total: rs(1000) })
  expect(day.payments.filter((p) => p.refund)).toMatchObject([{ direction: 'out', amount: rs(150) }])
})

test('voided entries stay listed, marked, and out of every total', () => {
  const s = open()
  const a = s.item('A', 10, rs(100))
  const sale = createSale(s.db, { customerId: s.customer, businessDate: D, receivedPaisa: 0, lines: [{ itemId: a, qty: 2, unitPricePaisa: rs(150) }] })
  const purchase = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId: a, qty: 1, unitCostPaisa: rs(100) }] })
  const expense = spend(s, 500)
  const payment = pay(s, 'in', 'customer', 100)
  voidSale(s.db, { id: sale, reason: 'x' })
  voidPurchase(s.db, { id: purchase, reason: 'x' })
  voidExpense(s.db, { id: expense, reason: 'x' })
  voidPayment(s.db, { id: payment, reason: 'x' })
  const day = getDay(s.db, D)
  expect(Object.values(day.totals).every((v) => v === 0)).toBe(true)
  expect([day.sales, day.purchases, day.expenses, day.payments].map((l) => l.map((r) => r.voided))).toEqual([[true], [true], [true], [true]])
  expect(() => voidExpense(s.db, { id: expense, reason: 'x' })).toThrowError(expect.objectContaining({ code: 'ALREADY_VOIDED' }))
})


test('profit and loss over a range, with the worked example', () => {
  const s = open()
  const a = s.item('A', 11, rs(100))
  createSale(s.db, { customerId: s.customer, businessDate: D, receivedPaisa: 0, lines: [{ itemId: a, qty: 10, unitPricePaisa: rs(200) }] })
  spend(s, 300, NEXT)
  createAdjustment(s.db, { itemId: a, qtyDelta: -1, reason: 'damaged', businessDate: NEXT })
  expect(profitAndLoss(s.db, D, NEXT)).toMatchObject({ grossProfit: rs(1000), expenses: rs(300), stockLoss: rs(100), netProfit: rs(600) })
  expect(profitAndLoss(s.db, D, D).netProfit).toBe(rs(1000))
  expect(profitAndLoss(s.db, NEXT, NEXT).netProfit).toBe(rs(-400))
})

test('dates in the future or before the first day of use are refused everywhere', () => {
  const s = open(D)
  const a = s.item('A', 5, rs(100))
  const sale = createSale(s.db, { customerId: s.customer, businessDate: D, receivedPaisa: 0, lines: [{ itemId: a, qty: 2, unitPricePaisa: rs(150) }] })
  const purchase = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, lines: [{ itemId: a, qty: 1, unitCostPaisa: rs(100) }] })
  const saleLine = getSale(s.db, sale).lines[0]!.id
  const purchaseLine = s.db.prepare('SELECT id FROM purchase_lines').pluck().get() as number
  const snapshot = () => ['sales', 'purchases', 'payments', 'expenses', 'sale_returns', 'purchase_returns', 'stock_adjustments', 'counters']
    .map((t) => s.db.prepare(`SELECT * FROM ${t}`).all())
  const before = snapshot()

  for (const [date, code] of [['2026-12-26', 'FUTURE_DATE'], [BEFORE, 'BEFORE_GO_LIVE']] as const) {
    const attempts = [
      () => createSale(s.db, { customerId: s.customer, businessDate: date, receivedPaisa: 0, lines: [{ itemId: a, qty: 1, unitPricePaisa: 1 }] }),
      () => createPurchase(s.db, { supplierId: s.supplier, businessDate: date, lines: [{ itemId: a, qty: 1, unitCostPaisa: 1 }] }),
      () => pay(s, 'in', 'customer', 1, 'cash', date),
      () => spend(s, 1, date),
      () => createAdjustment(s.db, { itemId: a, qtyDelta: 1, reason: 'count_correction', businessDate: date }),
      () => createSaleReturn(s.db, { saleId: sale, businessDate: date, lines: [{ saleLineId: saleLine, qty: 1 }] }),
      () => createPurchaseReturn(s.db, { purchaseId: purchase, businessDate: date, lines: [{ purchaseLineId: purchaseLine, qty: 1 }] })
    ]
    for (const attempt of attempts) expect(attempt).toThrowError(expect.objectContaining({ code }))
  }
  expect(snapshot()).toEqual(before)
})

test('the day in Pakistan starts at 19:00 UTC', () => {
  const s = open(D)
  vi.setSystemTime(new Date('2026-12-25T19:00:00Z'))
  expect(() => spend(s, 1, '2026-12-26')).not.toThrow()
})


test('an expense belongs to its own day, lowers only the second profit figure, and voiding restores it', () => {
  const s = open()
  const a = s.item('A', 5, rs(100))
  createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: a, qty: 1, unitPricePaisa: rs(150) }] })
  spend(s, 20)
  expect(getDay(s.db, D).totals).toMatchObject({ grossProfit: rs(50), expenses: rs(20), netProfit: rs(30) })
  expect(getDay(s.db, NEXT)).toMatchObject({ expenses: [], totals: { expenses: 0, netProfit: 0 } })
  // The day book carries the id that its Void button needs
  voidExpense(s.db, { id: getDay(s.db, D).expenses[0]!.id, reason: 'x' })
  expect(getDay(s.db, D).totals).toMatchObject({ grossProfit: rs(50), expenses: 0, netProfit: rs(50) })
})

test('expense categories: add and rename; one archived before archiving was removed works again', () => {
  const s = open()
  const tea = createCategory(s.db, '  Tea   and food ')
  expect(() => createCategory(s.db, 'tea and food')).toThrowError(expect.objectContaining({ code: 'NAME_DUPLICATE' }))
  expect(() => renameCategory(s.db, tea, 'RENT')).toThrowError(expect.objectContaining({ code: 'NAME_DUPLICATE' }))
  s.db.prepare('UPDATE expense_categories SET archived = 1 WHERE id = ?').run(tea)
  renameCategory(s.db, tea, 'Refreshments')
  expect(listCategories(s.db).map((c) => c.name)).toContain('Refreshments')
  createExpense(s.db, { categoryId: tea, amountPaisa: rs(5), method: 'cash', businessDate: D, note: 'cups' })
  expect(listExpenses(s.db, { text: 'cups' })).toMatchObject([{ docNo: 'EX-000001', category: 'Refreshments', amountPaisa: rs(5) }])
})

test('dashboard: today’s profit and expenses, and totals without advances', () => {
  const s = open()
  const a = s.item('A', 5, rs(100))
  s.db.prepare('UPDATE suppliers SET opening_balance_paisa = ? WHERE id = ?').run(rs(-700), s.supplier)
  createSale(s.db, { customerId: s.customer, businessDate: NEXT, receivedPaisa: rs(50), lines: [{ itemId: a, qty: 1, unitPricePaisa: rs(150) }] })
  spend(s, 20, NEXT)
  expect(getDashboard(s.db)).toEqual({ date: NEXT, sales: rs(150), expenses: rs(20), grossProfit: rs(50), netProfit: rs(30),
    receivable: rs(100), payable: 0 })
})

test('first day of use: a change is logged, and it cannot move past entries', () => {
  const s = open(BEFORE)
  const base = { ...readSettings(s.db), businessName: 'Hamza Autos' }
  saveSettings(s.db, { ...base, businessPhone: '1' })
  expect(audits(s)).toEqual([])

  const expense = spend(s, 1, BEFORE)
  expect(() => saveSettings(s.db, { ...base, goLiveDate: D, businessPhone: '2' }))
    .toThrowError(expect.objectContaining({ code: 'GO_LIVE_TOO_LATE' }))
  expect(readSettings(s.db)).toMatchObject({ goLiveDate: BEFORE, businessPhone: '1' })

  voidExpense(s.db, { id: expense, reason: 'x' })
  saveSettings(s.db, { ...base, goLiveDate: D })
  expect(audits(s).filter((a) => a.action === 'setting')).toEqual([
    { action: 'setting', entity: 'go_live_date', details: `${BEFORE} -> ${D}` }
  ])
})

test('a day before the first day of use is flagged', () => {
  const s = open(D)
  expect(getDay(s.db, BEFORE).beforeGoLive).toBe(true)
  expect(getDay(s.db, D).beforeGoLive).toBe(false)
})

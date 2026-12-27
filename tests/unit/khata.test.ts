import { expect, test } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAppApi } from '../../src/main/app-api'
import { openDatabase } from '../../src/main/db/connection'
import { MIGRATIONS, migrate } from '../../src/main/db/migrate'
import { addEntry, deleteEntry, deleteKhataPayment, editEntry, editKhataPayment, earlierRecords, listUnbilled } from '../../src/main/services/khata'
import { partyBalance, profitAndLoss } from '../../src/main/services/ledger'
import { updateParty } from '../../src/main/services/parties'
import { generateBill, getBill, listBills, previewBill, restoreBill } from '../../src/main/services/partyBills'
import { createPayment, partyPayments, voidPayment } from '../../src/main/services/payments'
import { voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import type { PartyType } from '../../src/shared/parties'
import { D, rs, shop, WALK_IN } from '../helpers/shop'

type Shop = ReturnType<typeof shop>
const profit = (s: Shop) => profitAndLoss(s.db, '0000-01-01', '9999-12-31').grossProfit
const partyId = (s: Shop, type: PartyType) => (type === 'customer' ? s.customer : s.supplier)
const balance = (s: Shop, type: PartyType) => partyBalance(s.db, type, partyId(s, type))
const add = (s: Shop, type: PartyType, itemId: number, qty: number, price: number, businessDate = D) =>
  addEntry(s.db, { type, partyId: partyId(s, type), itemId, qty, pricePaisa: rs(price), businessDate })
const pay = (s: Shop, type: PartyType, amount: number, direction: 'in' | 'out' = type === 'customer' ? 'in' : 'out') =>
  createPayment(s.db, { direction, partyType: type, partyId: partyId(s, type), amountPaisa: rs(amount), method: 'cash', businessDate: D })
const unbilled = (s: Shop, type: PartyType) => listUnbilled(s.db, type, partyId(s, type))
/** Everything ticked, as the screen starts. */
const all = (s: Shop, type: PartyType) => {
  const u = unbilled(s, type)
  return { type, partyId: partyId(s, type), entryIds: u.entries.map((e) => e.id), returnIds: u.returns.map((r) => r.id), paymentIds: u.payments.map((p) => p.id) }
}
const lineCost = (s: Shop, saleId: number) => s.db.prepare('SELECT cogs_paisa FROM sale_lines WHERE sale_id = ?').pluck().get(saleId)

test('Ahmed: owe 100,000, buy 24,000 and pay 74,000; the bill shows 124,000 and 50,000 remaining', () => {
  const s = shop()
  updateParty(s.db, 'supplier', { id: s.supplier, name: 'Ahmed', openingBalancePaisa: rs(100_000) })
  add(s, 'supplier', s.item('A'), 20, 1200)
  pay(s, 'supplier', 74_000)
  const id = generateBill(s.db, all(s, 'supplier'))
  expect(getBill(s.db, { type: 'supplier', id })).toMatchObject({
    docNo: 'SB-000001', name: 'Ahmed', subtotalPaisa: rs(24_000), previousPaisa: rs(100_000), totalPaisa: rs(124_000),
    paidPaisa: rs(74_000), returnsPaisa: 0, advanceBackPaisa: 0, remainingPaisa: rs(50_000)
  })
  expect(balance(s, 'supplier')).toBe(rs(50_000))
  expect(verifyData(s.db)).toEqual([])
})

test('Ali: bill one sale and the payment, then restore', () => {
  const s = shop()
  const item = s.item('A', 10, rs(100))
  const first = add(s, 'customer', item, 2, 150)
  const second = add(s, 'customer', item, 1, 200)
  const payment = pay(s, 'customer', 100)
  expect([balance(s, 'customer'), profit(s)]).toEqual([rs(400), rs(200)])

  const ticked = { type: 'customer' as const, partyId: s.customer, entryIds: [first], returnIds: [], paymentIds: [payment] }
  const figures = { previousPaisa: 0, subtotalPaisa: rs(300), totalPaisa: rs(300), paidPaisa: rs(100), remainingPaisa: rs(200) }
  expect(previewBill(s.db, ticked)).toMatchObject({ ...figures, selectedEntries: 1, unbilledEntries: 2, selectedPayments: 1 })
  expect(listBills(s.db, {})).toEqual([])
  const id = generateBill(s.db, ticked)
  expect(getBill(s.db, { type: 'customer', id })).toMatchObject({ ...figures, docNo: 'CB-000001', restored: false, entries: [{ id: first }] })
  expect(unbilled(s, 'customer').entries.map((e) => e.id)).toEqual([second])
  expect([balance(s, 'customer'), profit(s), s.stock(item).q]).toEqual([rs(400), rs(200), 7])

  restoreBill(s.db, { type: 'customer', id })
  expect(unbilled(s, 'customer')).toMatchObject({ entries: [{ id: first }, { id: second }], payments: [{ id: payment }], balancePaisa: rs(400) })
  expect(listBills(s.db, {})).toEqual([])
  expect(() => restoreBill(s.db, { type: 'customer', id })).toThrow('already restored')
  // The number of a restored bill is not used again
  generateBill(s.db, all(s, 'customer'))
  expect(listBills(s.db, { type: 'customer', partyId: s.customer })).toMatchObject([{ docNo: 'CB-000002', remainingPaisa: rs(400) }])
  expect(verifyData(s.db)).toEqual([])
})

test('a new purchase price reaches only the unsold pieces, and no sold piece or profit changes', () => {
  for (const price of [120, 80]) {
    const s = shop()
    const item = s.item('A')
    const id = add(s, 'supplier', item, 10, 100)
    add(s, 'customer', item, 8, 150)
    const before = profit(s)
    editEntry(s.db, { type: 'supplier', id, itemId: item, qty: 10, pricePaisa: rs(price), businessDate: D })
    expect(s.stock(item)).toEqual({ q: 2, v: rs(2 * price) })
    expect(profit(s)).toBe(before)
    expect(balance(s, 'supplier')).toBe(rs(10 * price))
    expect(verifyData(s.db)).toEqual([])
  }
})

test('unsold pieces are counted oldest sold first, and an edit keeps its place', () => {
  const s = shop()
  const item = s.item('A')
  const older = add(s, 'supplier', item, 10, 100, '2026-12-20')
  add(s, 'supplier', item, 10, 100, '2026-12-21')
  add(s, 'customer', item, 8, 150)
  // 12 left, 10 of them from the later purchase, so 2 from the older one
  const edit = (id: number, price: number) =>
    editEntry(s.db, { type: 'supplier', id, itemId: item, qty: 10, pricePaisa: rs(price), businessDate: '2026-12-20' })
  const again = edit(older, 160)
  expect(s.stock(item)).toEqual({ q: 12, v: rs(1200 + 2 * 60) })
  // Editing it once more does not turn it into the newest purchase
  edit(again, 100)
  expect(s.stock(item)).toEqual({ q: 12, v: rs(1200) })

  // All of the older lot sold: its price no longer touches the stock
  add(s, 'customer', item, 2, 150)
  edit(unbilled(s, 'supplier').entries[0]!.id, 500)
  expect(s.stock(item)).toEqual({ q: 10, v: rs(1000) })
  expect(verifyData(s.db)).toEqual([])
})

test('changing a purchase quantity: refused below what is gone, sold pieces keep their cost', () => {
  const s = shop()
  const item = s.item('A')
  const id = add(s, 'supplier', item, 10, 100)
  add(s, 'customer', item, 8, 150)
  const edit = (qty: number, price: number) => editEntry(s.db, { type: 'supplier', id, itemId: item, qty, pricePaisa: rs(price), businessDate: D })
  expect(() => edit(7, 100)).toThrow('cannot be less than 8')
  expect(s.stock(item)).toEqual({ q: 2, v: rs(200) })
  edit(12, 120)
  expect(s.stock(item)).toEqual({ q: 4, v: rs(4 * 120) })
  expect(verifyData(s.db)).toEqual([])
})

test('deleting an edited purchase takes out what it put in, not sold pieces at the new price', () => {
  const s = shop()
  const item = s.item('A')
  const first = add(s, 'supplier', item, 10, 100, '2026-12-20')
  add(s, 'supplier', item, 10, 100, '2026-12-21')
  add(s, 'customer', item, 8, 150)
  const edit = (id: number, price: number, note?: string) =>
    editEntry(s.db, { type: 'supplier', id, itemId: item, qty: 10, pricePaisa: rs(price), businessDate: '2026-12-20', note })
  const edited = edit(edit(first, 120), 120, 'checked')
  expect(s.stock(item)).toEqual({ q: 12, v: rs(1240) })
  deleteEntry(s.db, { type: 'supplier', id: edited })
  expect(s.stock(item)).toEqual({ q: 2, v: rs(200) })
  expect(verifyData(s.db)).toEqual([])
})

test('a new sale price, date or note keeps the cost; a new quantity takes the average again', () => {
  const s = shop()
  const item = s.item('A')
  add(s, 'supplier', item, 10, 100)
  const id = add(s, 'customer', item, 2, 150)
  add(s, 'supplier', item, 10, 200)
  const stock = s.stock(item)
  const price = editEntry(s.db, { type: 'customer', id, itemId: item, qty: 2, pricePaisa: rs(180), businessDate: '2026-12-22' })
  expect(lineCost(s, price)).toBe(rs(200))
  expect(s.stock(item)).toEqual(stock)
  expect(balance(s, 'customer')).toBe(rs(360))

  const more = editEntry(s.db, { type: 'customer', id: price, itemId: item, qty: 3, pricePaisa: rs(180), businessDate: D })
  expect(lineCost(s, more)).toBe(rs(450))
  expect(() => editEntry(s.db, { type: 'customer', id: more, itemId: item, qty: 21, pricePaisa: rs(180), businessDate: D })).toThrow('Only 20')
  expect(unbilled(s, 'customer').entries).toMatchObject([{ id: more, qty: 3 }])
  expect(verifyData(s.db)).toEqual([])
})

test('an identical entry is asked about: on adding, on editing and on generating', () => {
  const s = shop()
  const item = s.item('A', 20, rs(100))
  const entry = { type: 'customer' as const, partyId: s.customer, itemId: item, qty: 2, pricePaisa: rs(150), businessDate: D }
  addEntry(s.db, entry)
  expect(() => addEntry(s.db, entry)).toThrow('already added')
  expect(s.stock(item).q).toBe(18)
  const other = addEntry(s.db, { ...entry, qty: 3 })
  expect(() => editEntry(s.db, { type: 'customer', id: other, itemId: item, qty: 2, pricePaisa: rs(150), businessDate: D })).toThrow('already added')
  const twin = addEntry(s.db, { ...entry, allowDuplicate: true })
  // Only the note changes, so there is nothing new to ask about
  editEntry(s.db, { type: 'customer', id: twin, itemId: item, qty: 2, pricePaisa: rs(150), businessDate: D, note: 'x' })

  expect(previewBill(s.db, all(s, 'customer')).hasDuplicates).toBe(true)
  expect(() => generateBill(s.db, all(s, 'customer'))).toThrow('Generate anyway')
  expect(listBills(s.db, {})).toEqual([])
  generateBill(s.db, { ...all(s, 'customer'), allowDuplicate: true })
  // Billed entries still count
  expect(() => addEntry(s.db, entry)).toThrow('already added')
})

test('everything on a bill is locked until the bill is restored', () => {
  const s = shop()
  const item = s.item('A', 20, rs(100))
  const sale = add(s, 'customer', item, 5, 150)
  const purchase = add(s, 'supplier', item, 5, 100)
  const line = (type: PartyType) => unbilled(s, type).entries[0]!.lineId
  const saleReturn = createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: line('customer'), qty: 1 }] })
  const purchaseReturn = createPurchaseReturn(s.db, { purchaseId: purchase, businessDate: D, lines: [{ purchaseLineId: line('supplier'), qty: 1 }] })
  const received = pay(s, 'customer', 100)
  const paid = pay(s, 'supplier', 100)
  const customerBill = generateBill(s.db, all(s, 'customer'))
  generateBill(s.db, all(s, 'supplier'))

  const locked = [
    () => voidSale(s.db, { id: sale, reason: 'x', payment: 'keep' }),
    () => voidPurchase(s.db, { id: purchase, reason: 'x', payment: 'keep' }),
    () => voidSaleReturn(s.db, { id: saleReturn, reason: 'x' }),
    () => voidPurchaseReturn(s.db, { id: purchaseReturn, reason: 'x' }),
    () => voidPayment(s.db, { id: received, reason: 'x' }),
    () => voidPayment(s.db, { id: paid, reason: 'x' }),
    () => deleteEntry(s.db, { type: 'customer', id: sale }),
    () => deleteEntry(s.db, { type: 'supplier', id: purchase }),
    () => editEntry(s.db, { type: 'customer', id: sale, itemId: item, qty: 1, pricePaisa: rs(1), businessDate: D }),
    () => editEntry(s.db, { type: 'supplier', id: purchase, itemId: item, qty: 5, pricePaisa: rs(1), businessDate: D }),
    () => deleteKhataPayment(s.db, received),
    () => editKhataPayment(s.db, { id: paid, amountPaisa: 1, method: 'cash', businessDate: D })
  ]
  for (const attempt of locked) expect(attempt).toThrow(/on bill [CS]B-000001\. Restore the bill first/)
  expect(verifyData(s.db)).toEqual([])
  restoreBill(s.db, { type: 'customer', id: customerBill })
  voidSaleReturn(s.db, { id: saleReturn, reason: 'x' })
  deleteEntry(s.db, { type: 'customer', id: sale })
  deleteKhataPayment(s.db, received)
  expect(balance(s, 'customer')).toBe(0)
  expect(verifyData(s.db)).toEqual([])
})

test('a return follows its unbilled entry; after billing it is a row of its own', () => {
  const s = shop()
  const item = s.item('A', 10, rs(100))
  const sale = add(s, 'customer', item, 5, 100)
  const lineId = unbilled(s, 'customer').entries[0]!.lineId
  const back = () => createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: lineId, qty: 1 }] })
  const first = back()
  expect(() => deleteEntry(s.db, { type: 'customer', id: sale })).toThrow('has a return')
  expect(() => editEntry(s.db, { type: 'customer', id: sale, itemId: item, qty: 5, pricePaisa: rs(90), businessDate: D })).toThrow('has a return')
  const base = { type: 'customer' as const, partyId: s.customer, paymentIds: [] }
  // Ticking the return without its entry selects nothing; ticking the entry takes the return along
  expect(() => previewBill(s.db, { ...base, entryIds: [], returnIds: [first] })).toThrow('Nothing is selected')
  expect(previewBill(s.db, { ...base, entryIds: [sale], returnIds: [] })).toMatchObject({ returnsPaisa: rs(100), selectedReturns: 1, remainingPaisa: rs(400) })
  generateBill(s.db, { ...base, entryIds: [sale], returnIds: [] })
  expect(() => previewBill(s.db, all(s, 'customer'))).toThrow('nothing unbilled')

  const second = back()
  expect(unbilled(s, 'customer').returns).toMatchObject([{ id: second, entryId: sale, qty: 1, valuePaisa: rs(100), cashBackPaisa: 0 }])
  const id = generateBill(s.db, all(s, 'customer'))
  expect(getBill(s.db, { type: 'customer', id })).toMatchObject({ previousPaisa: rs(400), subtotalPaisa: 0, returnsPaisa: rs(100), remainingPaisa: rs(300) })
})

test('cash handed back: Returns is goods less cash, and an advance given back has its own line', () => {
  const s = shop()
  const item = s.item('A', 10, rs(100))
  const sale = add(s, 'customer', item, 5, 100)
  pay(s, 'customer', 440)
  // 100 of goods come back, but only the 40 he has paid beyond what he owes is handed over
  createSaleReturn(s.db, { saleId: sale, businessDate: D, refundCash: true, lines: [{ saleLineId: unbilled(s, 'customer').entries[0]!.lineId, qty: 1 }] })
  expect(unbilled(s, 'customer')).toMatchObject({ returns: [{ valuePaisa: rs(100), cashBackPaisa: rs(40) }], payments: [{ amountPaisa: rs(440) }] })
  expect(unbilled(s, 'customer').payments).toHaveLength(1)
  pay(s, 'customer', 25)
  pay(s, 'customer', 25, 'out')
  const id = generateBill(s.db, all(s, 'customer'))
  expect(getBill(s.db, { type: 'customer', id })).toMatchObject({
    subtotalPaisa: rs(500), returnsPaisa: rs(60), paidPaisa: rs(465), advanceBackPaisa: rs(25), remainingPaisa: 0,
    payments: [{ advanceBack: false }, { advanceBack: false }, { advanceBack: true }]
  })
  expect(balance(s, 'customer')).toBe(0)
  expect(verifyData(s.db)).toEqual([])
})

test('editing and deleting an unbilled payment', () => {
  const s = shop()
  const id = pay(s, 'supplier', 500)
  const next = editKhataPayment(s.db, { id, amountPaisa: rs(300), method: 'bank', businessDate: D })
  expect(unbilled(s, 'supplier')).toMatchObject({ payments: [{ id: next, amountPaisa: rs(300), method: 'bank' }], balancePaisa: rs(-300) })
  const back = pay(s, 'supplier', 100, 'in')
  expect(() => editKhataPayment(s.db, { id: back, amountPaisa: rs(400), method: 'cash', businessDate: D })).toThrow('more than the advance')
  deleteKhataPayment(s.db, back)
  deleteKhataPayment(s.db, next)
  expect(unbilled(s, 'supplier')).toMatchObject({ payments: [], balancePaisa: 0 })
})

test('counter sales and earlier records stay off the khata lists', () => {
  const s = shop()
  const item = s.item('A', 20, rs(100))
  // As the old Sales page saves it: not an entry
  const old = createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: item, qty: 2, unitPricePaisa: rs(150) }], receivedPaisa: rs(50) })
  expect(unbilled(s, 'customer')).toMatchObject({ entries: [], payments: [], balancePaisa: rs(250) })
  expect(() => deleteEntry(s.db, { type: 'customer', id: old })).toThrow('earlier record')
  const oldLine = s.db.prepare('SELECT id FROM sale_lines WHERE sale_id = ?').pluck().get(old) as number
  createSaleReturn(s.db, { saleId: old, businessDate: D, lines: [{ saleLineId: oldLine, qty: 1 }] })
  // A new return of it is new work, so it waits for a bill
  expect(previewBill(s.db, all(s, 'customer'))).toMatchObject({ previousPaisa: rs(250), returnsPaisa: rs(150), remainingPaisa: rs(100) })

  const counter = createSale(s.db, { customerId: WALK_IN, businessDate: D, lines: [{ itemId: item, qty: 1, unitPricePaisa: rs(150) }], receivedPaisa: rs(150) })
  const counterLine = s.db.prepare('SELECT id FROM sale_lines WHERE sale_id = ?').pluck().get(counter) as number
  createSaleReturn(s.db, { saleId: counter, businessDate: D, lines: [{ saleLineId: counterLine, qty: 1 }] })
  expect(() => listUnbilled(s.db, 'customer', WALK_IN)).toThrow('WALK_IN_FIXED')
  expect(() => addEntry(s.db, { type: 'customer', partyId: WALK_IN, itemId: item, qty: 1, pricePaisa: 1, businessDate: D })).toThrow('WALK_IN_FIXED')
  expect(verifyData(s.db)).toEqual([])
})

test('a stale list is refused', () => {
  const s = shop()
  const id = pay(s, 'customer', 10)
  const ticked = all(s, 'customer')
  deleteKhataPayment(s.db, id)
  pay(s, 'customer', 20)
  expect(() => generateBill(s.db, ticked)).toThrow('list has changed')
})

test('upgrading a version 5 database: old records are not unbilled, balances stay, nobody stays archived', () => {
  const db = openDatabase(join(mkdtempSync(join(tmpdir(), 'apk-')), 'v5.db'))
  migrate(db, MIGRATIONS.slice(0, 5))
  db.exec(`
    INSERT INTO customers (id, name, opening_balance_paisa, archived, created_at) VALUES (2, 'Ali', 50000, 1, 0);
    INSERT INTO suppliers (id, name, opening_balance_paisa, archived, created_at) VALUES (1, 'Ahmed', 900000, 1, 0);
    INSERT INTO sales (id, doc_no, customer_id, business_date, subtotal_paisa, total_paisa, cogs_paisa, created_at)
      VALUES (1, 'SL-000001', 2, '2026-12-24', 30000, 30000, 0, 0);
    INSERT INTO purchases (id, doc_no, supplier_id, business_date, total_paisa, created_at) VALUES (1, 'PU-000001', 1, '2026-12-24', 70000, 0);
    INSERT INTO payments (doc_no, direction, customer_id, amount_paisa, method, business_date, created_at)
      VALUES ('RC-000001', 'in', 2, 20000, 'cash', '2026-12-24', 0);
    INSERT INTO payments (doc_no, direction, supplier_id, amount_paisa, method, business_date, created_at)
      VALUES ('PV-000001', 'out', 1, 40000, 'cash', '2026-12-24', 0);`)
  expect(migrate(db)).not.toBeNull()
  expect([partyBalance(db, 'customer', 2), partyBalance(db, 'supplier', 1)]).toEqual([60000, 930000])
  for (const [type, id] of [['customer', 2], ['supplier', 1]] as const) {
    expect(listUnbilled(db, type, id)).toMatchObject({ entries: [], returns: [], payments: [] })
    expect(db.prepare(`SELECT archived FROM ${type}s WHERE id = ?`).pluck().get(id)).toBe(0)
  }
  db.close()
})

test('earlier records and the source of each payment', () => {
  const s = shop()
  const item = s.item('A', 20, rs(100))
  const old = createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: item, qty: 2, unitPricePaisa: rs(150) }], receivedPaisa: rs(50) })
  const entry = add(s, 'customer', item, 1, 150)
  pay(s, 'customer', 100)
  generateBill(s.db, all(s, 'customer'))
  pay(s, 'customer', 20)
  expect(earlierRecords(s.db, 'customer', s.customer)).toMatchObject([{ id: old, items: '2 × Bearing - NSK - A', totalPaisa: rs(300), voided: false }])
  expect(entry).toBeGreaterThan(old)
  expect(partyPayments(s.db, 'customer', s.customer).map((p) => [p.billNo, p.unbilled, p.source])).toEqual(
    [['', true, ''], ['CB-000001', false, ''], ['', false, 'SL-000001']])
})

test('the screen commands reach the engine', async () => {
  const data = mkdtempSync(join(tmpdir(), 'apk-')), usb = mkdtempSync(join(tmpdir(), 'apk-'))
  const api = createAppApi(join(data, 'khata.db'), { folder: async () => null, backupFile: async () => null })
  const call = async <T>(reply: Promise<{ ok: true; data: T } | { ok: false; code: string }>) => {
    const r = await reply
    if (!r.ok) throw new Error(r.code)
    return r.data
  }
  const locked = await api.call('partyBills.list', {})
  expect(locked).toMatchObject({ ok: false, code: 'NOT_ALLOWED' })
  await call(api.call('setup.complete', { password: 'secret1', settings: { businessName: 'Hamza Autos', businessAddress: '', businessPhone: '',
    billFooter: '', goLiveDate: '2026-12-20', backupFolder: usb, backupFolder2: '' } }))
  const { id: partyId } = await call(api.call('suppliers.create', { name: 'Ahmed', openingBalancePaisa: rs(100_000) }))
  const nameId = (await call(api.call('masters.create', { kind: 'item_names', name: 'Bearing' }))).id
  const companyId = (await call(api.call('masters.create', { kind: 'companies', name: 'NSK' }))).id
  const warehouse = (await call(api.call('masters.create', { kind: 'warehouses', name: 'Shop' }))).id
  const { id: itemId } = await call(api.call('items.create', { nameId, companyId, code: '6204', warehouseIds: [warehouse] }))
  const entry = { type: 'supplier' as const, partyId, itemId, qty: 20, pricePaisa: rs(1200), businessDate: D, supplierBillNo: 'A-9' }
  const added = await call(api.call('khata.add', entry))
  expect(await api.call('khata.add', entry)).toMatchObject({ ok: false, code: 'DUPLICATE_ENTRY' })
  await call(api.call('khata.edit', { type: 'supplier', id: added.id, itemId, qty: 20, pricePaisa: rs(1300), businessDate: D }))
  await call(api.call('payments.create', { direction: 'out', partyType: 'supplier', partyId, amountPaisa: rs(74_000), method: 'cash', businessDate: D }))
  const u = await call(api.call('khata.unbilled', { type: 'supplier', partyId }))
  expect(u).toMatchObject({ entries: [{ supplierBillNo: 'A-9', totalPaisa: rs(26_000) }], balancePaisa: rs(52_000) })
  const ticked = { type: 'supplier' as const, partyId, entryIds: u.entries.map((e) => e.id), returnIds: [], paymentIds: u.payments.map((p) => p.id) }
  expect(await call(api.call('partyBills.preview', ticked))).toMatchObject({ totalPaisa: rs(126_000), remainingPaisa: rs(52_000) })
  const { id } = await call(api.call('partyBills.generate', ticked))
  expect(await call(api.call('partyBills.list', {}))).toMatchObject([{ type: 'supplier', docNo: 'SB-000001', name: 'Ahmed' }])
  await call(api.call('partyBills.restore', { type: 'supplier', id }))
  expect(await call(api.call('partyBills.get', { type: 'supplier', id }))).toMatchObject({ restored: true, entries: [] })
  await call(api.call('khata.deletePayment', { id: u.payments[0]!.id }))
  await call(api.call('khata.delete', { type: 'supplier', id: u.entries[0]!.id }))
  expect(await call(api.call('khata.unbilled', { type: 'supplier', partyId }))).toMatchObject({ entries: [], payments: [], balancePaisa: rs(100_000) })
  api.close()
})

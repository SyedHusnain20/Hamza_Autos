import { expect, test } from 'vitest'
import { statement } from '../../src/main/services/ledger'
import { createPurchase, getPurchase, listPurchases, voidPurchase } from '../../src/main/services/purchases'
import { archiveParty, getParty, listParties, updateParty } from '../../src/main/services/parties'
import { verifyData } from '../../src/main/services/verify'
import { D, rs, shop } from '../helpers/shop'

function bought(paid: number) {
  const s = shop()
  const item = s.item('A')
  const id = createPurchase(s.db, {
    supplierId: s.supplier, businessDate: D, supplierInvoiceNo: 'INV-7', paidPaisa: rs(paid),
    lines: [{ itemId: item, qty: 10, unitCostPaisa: rs(1200) }]
  })
  return { ...s, itemId: item, id }
}

test('buy 12,000 paying 4,000: the khata shows the purchase, then the payment, and 8,000 due', () => {
  const s = bought(4000)
  expect(statement(s.db, 'supplier', s.supplier).rows.map((r) => [r.docNo.slice(0, 2), r.balance])).toEqual([['PU', rs(12000)], ['PV', rs(8000)]])
  expect(listParties(s.db, 'supplier', false)[0]?.balancePaisa).toBe(rs(8000))
  expect(getPurchase(s.db, s.id)).toMatchObject({ paidPaisa: rs(4000), totalPaisa: rs(12000), voided: false, lines: [{ qty: 10 }] })
  expect(listPurchases(s.db, { text: 'inv-7 nsk' })).toHaveLength(1)
  expect(listPurchases(s.db, { text: '', from: '2027-01-01' })).toHaveLength(0)
  expect(() => archiveParty(s.db, 'supplier', s.supplier, true)).toThrow('PARTY_HAS_BALANCE')
})

test('void asks about money already paid; refund and advance give different balances', () => {
  for (const [payment, balance] of [['refund', 0], ['keep', -4000]] as const) {
    const s = bought(4000)
    expect(() => voidPurchase(s.db, { id: s.id, reason: 'mistake' })).toThrow('Choose')
    voidPurchase(s.db, { id: s.id, reason: 'mistake', payment })
    expect(getParty(s.db, 'supplier', s.supplier).balancePaisa).toBe(rs(balance))
    expect(s.stock(s.itemId)).toEqual({ q: 0, v: 0 })
    expect(verifyData(s.db)).toEqual([])
  }
})

test('buying into archived records is refused, and nothing is saved', () => {
  const s = bought(0)
  const line = { itemId: s.itemId, qty: 1, unitCostPaisa: rs(100) }
  const base = { supplierId: s.supplier, businessDate: D, lines: [line] }
  const empty = s.item('B')
  s.db.prepare('UPDATE items SET archived = 1 WHERE id = ?').run(empty)
  expect(() => createPurchase(s.db, { ...base, lines: [line, { ...line, itemId: empty }] })).toThrow('archived')
  expect(listPurchases(s.db, { text: '' })).toHaveLength(1)
  expect(s.stock(s.itemId).q).toBe(10)
})

test('voiding brings an archived supplier back when a balance appears', () => {
  const s = bought(12000)
  archiveParty(s.db, 'supplier', s.supplier, true)
  voidPurchase(s.db, { id: s.id, reason: 'mistake', payment: 'keep' })
  expect(getParty(s.db, 'supplier', s.supplier)).toMatchObject({ archived: false, balancePaisa: rs(-12000) })
})

/** We owe 100,000, buy 24,000 and pay 74,000 with it. */
function overpaid() {
  const s = shop()
  updateParty(s.db, 'supplier', { id: s.supplier, name: 'Karachi Traders', openingBalancePaisa: rs(100_000) })
  const item = s.item('A')
  const id = createPurchase(s.db, {
    supplierId: s.supplier, businessDate: D, paidPaisa: rs(74_000), lines: [{ itemId: item, qty: 20, unitCostPaisa: rs(1200) }]
  })
  const balance = () => getParty(s.db, 'supplier', s.supplier).balancePaisa
  return { ...s, id, balance }
}

test('paying more than the purchase pays off older dues', () => {
  const s = overpaid()
  expect(s.balance()).toBe(rs(50_000))
  expect(verifyData(s.db)).toEqual([])
})

test('voiding an overpaid purchase: only the purchase total comes back, the extra stays paid', () => {
  for (const [payment, refunded, balance] of [['refund', 24_000, 50_000], ['keep', 0, 26_000]] as const) {
    const s = overpaid()
    voidPurchase(s.db, { id: s.id, reason: 'mistake', payment })
    expect(s.db.prepare("SELECT coalesce(sum(amount_paisa), 0) FROM payments WHERE direction = 'in'").pluck().get()).toBe(rs(refunded))
    expect(s.balance()).toBe(rs(balance))
    expect(verifyData(s.db)).toEqual([])
  }
})

test('voiding a free purchase that had money paid with it records no refund', () => {
  const s = shop()
  const item = s.item('A')
  const id = createPurchase(s.db, { supplierId: s.supplier, businessDate: D, paidPaisa: rs(500), lines: [{ itemId: item, qty: 1, unitCostPaisa: 0 }] })
  voidPurchase(s.db, { id, reason: 'mistake' })
  expect(getParty(s.db, 'supplier', s.supplier).balancePaisa).toBe(rs(-500))
})

test('a change to an opening balance is recorded', () => {
  const s = shop()
  updateParty(s.db, 'supplier', { id: s.supplier, name: 'Karachi Traders', openingBalancePaisa: rs(500) })
  expect(getParty(s.db, 'supplier', s.supplier).balancePaisa).toBe(rs(500))
  expect(s.db.prepare("SELECT details FROM audit_log WHERE action = 'opening_balance'").pluck().all()).toEqual(['0 -> 50000'])
})

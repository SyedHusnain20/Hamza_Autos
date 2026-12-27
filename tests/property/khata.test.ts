import fc from 'fast-check'
import { expect, test } from 'vitest'
import { addEntry, deleteEntry, deleteKhataPayment, editEntry, editKhataPayment, listUnbilled } from '../../src/main/services/khata'
import { partyBalance, profitAndLoss } from '../../src/main/services/ledger'
import { generateBill, getBill, listBills, previewBill, restoreBill } from '../../src/main/services/partyBills'
import { createPayment, voidPayment } from '../../src/main/services/payments'
import { createPurchase, voidPurchase } from '../../src/main/services/purchases'
import { createPurchaseReturn, createSaleReturn, voidPurchaseReturn, voidSaleReturn } from '../../src/main/services/returns'
import { createSale, voidSale } from '../../src/main/services/sales'
import { verifyData } from '../../src/main/services/verify'
import { DomainError } from '../../src/shared/errors'
import type { KhataRows } from '../../src/shared/khata'
import type { PartyType } from '../../src/shared/parties'
import { shop, WALK_IN } from '../helpers/shop'

const DATES = ['2026-12-20', '2026-12-21', '2026-12-22']
const LATER = '2026-12-23'
const KINDS = ['add', 'add', 'add', 'add', 'editPrice', 'edit', 'delete', 'pay', 'pay', 'editPay', 'deletePay',
  'return', 'return', 'void', 'oldPage', 'generate', 'generate', 'restore'] as const
const op = fc.record({
  kind: fc.constantFrom(...KINDS), type: fc.constantFrom<PartyType>('customer', 'supplier'), date: fc.constantFrom(...DATES),
  qty: fc.integer({ min: 1, max: 5 }), price: fc.integer({ min: 0, max: 30_000 }), pick: fc.nat(1000), ticks: fc.nat(4095),
  flag: fc.boolean(), second: fc.boolean()
})

test('bills never change a balance, stock or profit, and no row is billed twice', () => {
  const done: Record<string, number> = {}
  fc.assert(fc.property(fc.array(op, { maxLength: 50, size: 'max' }), (ops) => {
    const s = shop()
    const { db } = s
    const items = [s.item('A', 30, 10_000), s.item('B', 20, 25_000)]
    const party = { customer: s.customer, supplier: s.supplier }
    const books = () => [
      db.prepare('SELECT qty_on_hand, stock_value_paisa FROM items ORDER BY id').all(),
      partyBalance(db, 'customer', s.customer), partyBalance(db, 'supplier', s.supplier),
      profitAndLoss(db, '0000-01-01', '9999-12-31')
    ]
    const ids = (table: string, where = "status = 'posted'") => db.prepare(`SELECT id FROM ${table} WHERE ${where}`).pluck().all() as number[]
    const stock = (id: number) => s.stock(id)
    /** What unbilled rows do to the balance, worked out here and not by the code under test. */
    const effect = (type: PartyType, rows: KhataRows) => rows.entries.reduce((t, e) => t + e.totalPaisa, 0)
      - rows.returns.reduce((t, r) => t + r.valuePaisa - r.cashBackPaisa, 0)
      - rows.payments.reduce((t, p) => t + (p.direction === (type === 'customer' ? 'in' : 'out') ? p.amountPaisa : -p.amountPaisa), 0)

    for (const o of ops) {
      const { type } = o
      const partyId = party[type]
      const chosen = <T>(list: T[]): T | undefined => list[o.pick % Math.max(1, list.length)]
      const item = items[o.second ? 1 : 0]!
      const open = listUnbilled(db, type, partyId)
      const count = (what: string = o.kind) => { done[what] = (done[what] ?? 0) + 1 }
      try {
        if (o.kind === 'add') {
          addEntry(db, { type, partyId, itemId: item, qty: o.qty, pricePaisa: o.price, businessDate: o.date, allowDuplicate: o.flag })
          count()
        }
        if (o.kind === 'editPrice' || o.kind === 'edit') {
          const e = chosen(open.entries)
          if (e) {
            const sameOnly = o.kind === 'editPrice'
            const next = { type, id: e.id, itemId: sameOnly ? e.itemId : item, qty: sameOnly ? e.qty : o.qty,
              pricePaisa: o.price, businessDate: sameOnly ? e.date : o.date, allowDuplicate: true }
            const before = stock(e.itemId)
            const earned = profitAndLoss(db, '0000-01-01', '9999-12-31').grossProfit
            editEntry(db, next)
            count()
            const after = stock(e.itemId)
            const now = profitAndLoss(db, '0000-01-01', '9999-12-31').grossProfit
            if (type === 'supplier') {
              // A purchase edit never touches what was already sold
              expect(now).toBe(earned)
              if (sameOnly) {
                expect(after.q).toBe(before.q)
                const change = after.v - before.v
                expect(Math.abs(change)).toBeLessThanOrEqual(Math.abs(o.price - e.pricePaisa) * Math.min(e.qty, before.q))
                if (o.price >= e.pricePaisa) expect(change).toBeGreaterThanOrEqual(0)
                else expect(change).toBeLessThanOrEqual(0)
              }
            } else if (sameOnly) {
              expect(after).toEqual(before)
              expect(now).toBe(earned + (o.price - e.pricePaisa) * e.qty)
            }
          }
        }
        if (o.kind === 'delete') {
          const e = chosen(open.entries)
          if (e) { deleteEntry(db, { type, id: e.id }); count() }
        }
        if (o.kind === 'pay') {
          createPayment(db, { direction: (type === 'customer') === (o.pick % 4 !== 0) ? 'in' : 'out', partyType: type, partyId,
            amountPaisa: o.price + 1, method: 'cash', businessDate: o.date })
          count()
        }
        if (o.kind === 'editPay') {
          const p = chosen(open.payments)
          if (p) { editKhataPayment(db, { id: p.id, amountPaisa: o.price + 1, method: 'bank', businessDate: o.date }); count() }
        }
        if (o.kind === 'deletePay') {
          const p = chosen(open.payments)
          if (p) { deleteKhataPayment(db, p.id); count() }
        }
        if (o.kind === 'return') {
          const t = type === 'customer' ? 'sale' : 'purchase'
          const line = chosen(db.prepare(`SELECT l.id, l.${t}_id doc, l.qty - l.returned_qty spare FROM ${t}_lines l JOIN ${t}s d ON d.id = l.${t}_id
            WHERE d.status = 'posted' AND l.qty > l.returned_qty`).all() as { id: number; doc: number; spare: number }[])
          if (line) {
            const qty = 1 + ((o.qty - 1) % line.spare)
            if (type === 'customer') createSaleReturn(db, { saleId: line.doc, businessDate: LATER, refundCash: o.flag, lines: [{ saleLineId: line.id, qty }] })
            else createPurchaseReturn(db, { purchaseId: line.doc, businessDate: LATER, lines: [{ purchaseLineId: line.id, qty }] })
            count()
          }
        }
        if (o.kind === 'void') {
          // The older screens void anything; on a bill they must be refused
          const [table, undo] = ([
            ['sales', (id: number) => {
              const walkIn = db.prepare('SELECT customer_id FROM sales WHERE id = ?').pluck().get(id) === WALK_IN
              voidSale(db, { id, reason: 'x', payment: walkIn ? 'refund' : 'keep' })
            }],
            ['purchases', (id: number) => voidPurchase(db, { id, reason: 'x', payment: 'keep' })],
            ['payments', (id: number) => voidPayment(db, { id, reason: 'x' })],
            ['sale_returns', (id: number) => voidSaleReturn(db, { id, reason: 'x' })],
            ['purchase_returns', (id: number) => voidPurchaseReturn(db, { id, reason: 'x' })]
          ] as const)[o.ticks % 5]!
          const id = chosen(ids(table))
          if (id) { undo(id); count() }
        }
        if (o.kind === 'oldPage') {
          const lines = [{ itemId: item, qty: o.qty }]
          if (type === 'supplier') createPurchase(db, { supplierId: partyId, businessDate: o.date, paidPaisa: o.flag ? o.price : 0,
            lines: lines.map((l) => ({ ...l, unitCostPaisa: o.price })) })
          else createSale(db, { customerId: o.flag ? WALK_IN : partyId, businessDate: o.date, receivedPaisa: o.flag ? o.qty * o.price : 0,
            lines: lines.map((l) => ({ ...l, unitPricePaisa: o.price })) })
          count()
        }
        if (o.kind === 'generate') {
          // Usually everything, sometimes some rows unticked
          const tick = <T extends { id: number }>(rows: T[], shift: number) =>
            rows.filter((_, i) => o.flag || (o.ticks >> ((i + shift) % 12)) & 1).map((r) => r.id)
          const selection = { type, partyId, entryIds: tick(open.entries, 0), returnIds: tick(open.returns, 4), paymentIds: tick(open.payments, 8) }
          const before = books()
          const preview = previewBill(db, selection)
          const id = generateBill(db, { ...selection, allowDuplicate: true })
          count()
          expect(books()).toEqual(before)
          const bill = getBill(db, { type, id })
          const { selectedEntries, unbilledEntries, selectedReturns, selectedPayments, hasDuplicates, ...figures } = preview
          expect(bill).toMatchObject(figures)
          expect([bill.entries.length, bill.returns.length]).toEqual([selectedEntries, selectedReturns])
          expect(bill.payments).toHaveLength(selectedPayments)
          const left = listUnbilled(db, type, partyId)
          expect(left.entries).toHaveLength(unbilledEntries - selectedEntries)
          expect(typeof hasDuplicates).toBe('boolean')
          expect(bill.remainingPaisa + effect(type, left)).toBe(left.balancePaisa)
          expect(bill.previousPaisa + effect(type, bill)).toBe(bill.remainingPaisa)
          expect(verifyData(db)).toEqual([])
        }
        if (o.kind === 'restore') {
          const bill = chosen(listBills(db, { type }))
          if (bill) {
            const before = books()
            restoreBill(db, { type, id: bill.id })
            count()
            expect(books()).toEqual(before)
            expect(verifyData(db)).toEqual([])
          }
        }
      } catch (e) {
        if (!(e instanceof DomainError)) throw e
        if (e.code === 'ON_A_BILL') count('refusedOnABill')
      }
    }

    expect(verifyData(db)).toEqual([])
    const billed = listBills(db, {}).flatMap((b) => {
      const d = getBill(db, { type: b.type, id: b.id })
      return [...d.entries.map((r) => `${b.type} entry ${r.id}`), ...d.returns.map((r) => `${b.type} return ${r.id}`),
        ...d.payments.map((r) => `payment ${r.id}`)]
    })
    expect(new Set(billed).size).toBe(billed.length)
    db.close() // 10,000 open databases do not fit in memory
  }), { numRuns: Number(process.env['PROPERTY_RUNS'] ?? 200) })

  // A test that is mostly refused proves nothing: every kind of action must really happen
  console.log('successful actions', done)
  for (const kind of [...KINDS, 'refusedOnABill']) expect(done[kind] ?? 0, kind).toBeGreaterThan(10)
}, 3_600_000)

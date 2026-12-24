import { expect, test } from 'vitest'
import { openDatabase } from '../../src/main/db/connection'
import { MIGRATIONS, migrate } from '../../src/main/db/migrate'
import { createAdjustment, voidAdjustment } from '../../src/main/services/adjustments'
import { backupTo, listBackups } from '../../src/main/services/backup'
import { billHtml } from '../../src/main/services/bill'
import { listItems } from '../../src/main/services/items'
import { partyBalance, profitAndLoss } from '../../src/main/services/ledger'
import { archiveParty, getParty, listParties } from '../../src/main/services/parties'
import { createPayment } from '../../src/main/services/payments'
import { costLines, createSale, getSale, voidSale } from '../../src/main/services/sales'
import { readSettings } from '../../src/main/services/settings'
import { verifyData } from '../../src/main/services/verify'
import { createParty } from '../../src/main/services/masters'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { D, WALK_IN, rs, shop } from '../helpers/shop'

const code = (c: string) => expect.objectContaining({ code: c })
type Shop = ReturnType<typeof shop>
const sell = (s: Shop, itemId: number, qty: number, price: number, received = 0, customerId = s.customer) =>
  createSale(s.db, { customerId, businessDate: D, lines: [{ itemId, qty, unitPricePaisa: rs(price) }], receivedPaisa: rs(received) })
const owing = (s: Shop) => createParty(s.db, 'customers', { name: 'Bilal', openingBalancePaisa: rs(5000) })

test('voiding an overpaid sale refunds only the bill amount', () => {
  const s = shop(), a = s.item('A', 10, rs(100)), c = owing(s)
  const sale = sell(s, a, 2, 1000, 4000, c)
  expect(partyBalance(s.db, 'customer', c)).toBe(rs(3000))
  voidSale(s.db, { id: sale, reason: 'x', payment: 'refund' })
  expect(partyBalance(s.db, 'customer', c)).toBe(rs(3000))
  expect(s.db.prepare(`SELECT amount_paisa FROM payments WHERE direction = 'out'`).pluck().get()).toBe(rs(2000))
})

test('voiding an overpaid sale and keeping the money keeps all of it', () => {
  const s = shop(), a = s.item('A', 10, rs(100)), c = owing(s)
  voidSale(s.db, { id: sell(s, a, 2, 1000, 4000, c), reason: 'x', payment: 'keep' })
  expect(partyBalance(s.db, 'customer', c)).toBe(rs(1000))
})

test('a bill keeps the balance it was made with', () => {
  const s = shop(), a = s.item('A', 10, rs(100)), c = owing(s)
  const sale = sell(s, a, 2, 1000, 500, c)
  createPayment(s.db, { direction: 'in', partyType: 'customer', partyId: c, amountPaisa: rs(6000), method: 'cash', businessDate: D })
  sell(s, a, 1, 100, 0, c)
  expect(getSale(s.db, sale)).toMatchObject({ previousPaisa: rs(5000), receivedPaisa: rs(500), totalPaisa: rs(2000) })
  const html = billHtml(getSale(s.db, sale), readSettings(s.db))
  expect(html).toContain('Previous balance</td><td class="n">Rs. 5,000')
  expect(html).toContain('New balance</td><td class="n">Rs. 6,500')
})

test('the printed bill has no cost or profit, and escapes typed text', () => {
  const s = shop(), a = s.item('<b>&', 10, rs(77))
  const html = billHtml(getSale(s.db, sell(s, a, 2, 150, 300, WALK_IN)), readSettings(s.db))
  expect(html).not.toMatch(/cost|profit|\b154\b|\b146\b/i)
  expect(html).toContain('&#60;b&#62;&#38;')
  expect(html).not.toContain('Previous balance')
})

test('preview cost equals stored cost, with the same item on two lines', () => {
  const s = shop(), a = s.item('A', 3, 3333)
  const lines = [{ itemId: a, qty: 1 }, { itemId: a, qty: 2 }]
  const preview = costLines(s.db, lines).map((l) => l.cost)
  const sale = createSale(s.db, { customerId: s.customer, businessDate: D, lines: lines.map((l) => ({ ...l, unitPricePaisa: rs(50) })) })
  expect(getSale(s.db, sale).lines.map((l) => l.costPaisa)).toEqual(preview)
  expect(costLines(s.db, [{ itemId: a, qty: 1 }])[0]?.cost).toBeNull()
})

test('two drafts cannot oversell', () => {
  const s = shop(), a = s.item('A', 5, rs(100))
  sell(s, a, 4, 150)
  expect(() => sell(s, a, 4, 150)).toThrow(code('OUT_OF_STOCK'))
  expect(s.stock(a)).toEqual({ q: 1, v: rs(100) })
  expect(listItems(s.db, { text: '', warehouseIds: [], stock: 'all', archived: false })[0]?.lastSoldPaisa).toBe(rs(150))
})

test('archived records cannot be sold, and a void restores them', () => {
  const s = shop(), a = s.item('A', 1, rs(100))
  const sale = sell(s, a, 1, 150, 150)
  s.db.prepare('UPDATE items SET archived = 1').run()
  archiveParty(s.db, 'customer', s.customer, true)
  expect(() => sell(s, s.item('B', 1, 1), 1, 1)).toThrow(code('ARCHIVED'))
  voidSale(s.db, { id: sale, reason: 'x', payment: 'keep' })
  expect(s.db.prepare('SELECT archived FROM items WHERE id = ?').pluck().get(a)).toBe(0)
  expect(getParty(s.db, 'customer', s.customer).archived).toBe(false)
  expect(s.stock(a)).toEqual({ q: 1, v: rs(100) })
})

test('walk-in has no khata and cannot be changed', () => {
  const s = shop()
  expect(listParties(s.db, 'customer', false).map((c) => c.name)).toEqual(['Ali'])
  expect(() => archiveParty(s.db, 'customer', WALK_IN, true)).toThrow(code('WALK_IN_FIXED'))
  expect(() => getParty(s.db, 'customer', WALK_IN)).toThrow(code('WALK_IN_FIXED'))
})

test('opening entry mistake corrects stock without touching profit, and can be voided', () => {
  const s = shop(), a = s.item('A', 100, rs(100))
  sell(s, a, 5, 150)
  const before = profitAndLoss(s.db, '0000-01-01', '9999-12-31').netProfit
  const fix = createAdjustment(s.db, { itemId: a, qtyDelta: -90, reason: 'opening_mistake', businessDate: D })
  expect(s.stock(a)).toEqual({ q: 5, v: rs(500) })
  expect(profitAndLoss(s.db, '0000-01-01', '9999-12-31')).toMatchObject({ stockLoss: 0, netProfit: before })
  expect(() => createAdjustment(s.db, { itemId: a, qtyDelta: -11, reason: 'opening_mistake', businessDate: D })).toThrow(code('OPENING_TOO_MANY'))
  voidAdjustment(s.db, { id: fix, reason: 'x' })
  expect(s.stock(a)).toEqual({ q: 95, v: rs(9500) })
  expect(verifyData(s.db)).toEqual([])
})

test('stock cannot be added to an archived item', () => {
  const s = shop(), a = s.item('A')
  s.db.prepare('UPDATE items SET archived = 1').run()
  expect(() => createAdjustment(s.db, { itemId: a, qtyDelta: 1, reason: 'other', unitCostPaisa: 1, businessDate: D })).toThrow(code('ARCHIVED'))
})

test('migration 4 keeps earlier adjustments', () => {
  const db = openDatabase(':memory:')
  migrate(db, MIGRATIONS.slice(0, 3))
  db.exec(`INSERT INTO item_names (name, created_at) VALUES ('n', 0); INSERT INTO companies (name, created_at) VALUES ('c', 0);
    INSERT INTO items (name_id, company_id, code, search_text, created_at, updated_at) VALUES (1, 1, 'x', '', 0, 0);
    INSERT INTO stock_adjustments (doc_no, item_id, qty_delta, value_delta_paisa, reason, business_date, created_at)
    VALUES ('AD-000001', 1, 1, 5, 'other', '${D}', 0)`)
  migrate(db)
  expect(db.prepare('SELECT doc_no, reason, status FROM stock_adjustments').all())
    .toEqual([{ doc_no: 'AD-000001', reason: 'other', status: 'posted' }])
})

test('two backups on one day both survive, newest first', () => {
  const s = shop(), folder = mkdtempSync(join(tmpdir(), 'apk-b-'))
  const at = Date.UTC(2026, 11, 25, 9, 0, 0)
  backupTo(s.db, [folder], at)
  backupTo(s.db, [folder], at)
  expect(listBackups([folder]).map((f) => f.name)).toEqual(['khata-2026-12-25_140001.db', 'khata-2026-12-25_140000.db'])
})

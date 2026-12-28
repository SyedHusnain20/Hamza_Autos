import { expect, test } from 'vitest'
import { partyBillHtml } from '../../src/main/services/partyBillDoc'
import { addEntry, listUnbilled } from '../../src/main/services/khata'
import { updateParty } from '../../src/main/services/parties'
import { generateBill, getBill, restoreBill } from '../../src/main/services/partyBills'
import { createPayment } from '../../src/main/services/payments'
import { createSaleReturn } from '../../src/main/services/returns'
import type { PartyType } from '../../src/shared/parties'
import { D, rs, shop } from '../helpers/shop'

type Shop = ReturnType<typeof shop>
const settings = {
  businessName: 'Hamza Autos', businessAddress: 'Orient Plaza Hyderabad', businessPhone: '03003241123',
  billFooter: 'Powered by R&R Digital Solutions', goLiveDate: '2026-12-01', backupFolder: 'x', backupFolder2: ''
}
const partyId = (s: Shop, type: PartyType) => (type === 'customer' ? s.customer : s.supplier)
const add = (s: Shop, type: PartyType, itemId: number, qty: number, price: number, note?: string) =>
  addEntry(s.db, { type, partyId: partyId(s, type), itemId, qty, pricePaisa: rs(price), businessDate: D, note })
const pay = (s: Shop, type: PartyType, amount: number, direction: 'in' | 'out') =>
  createPayment(s.db, { direction, partyType: type, partyId: partyId(s, type), amountPaisa: rs(amount), method: 'cash', businessDate: D })
const bill = (s: Shop, type: PartyType) => {
  const u = listUnbilled(s.db, type, partyId(s, type))
  return generateBill(s.db, { type, partyId: partyId(s, type),
    entryIds: u.entries.map((e) => e.id), returnIds: u.returns.map((r) => r.id), paymentIds: u.payments.map((p) => p.id) })
}
const html = (s: Shop, type: PartyType, id: number) => partyBillHtml(getBill(s.db, { type, id }), settings)
/** The totals table as "label value" lines. */
const totals = (page: string) => [...page.split('<table class="sums">')[1]!.split('</table>')[0]!.matchAll(/<td>(.*?)<\/td><td class="n">(.*?)<\/td>/g)]
  .map((m) => `${m[1]} ${m[2]}`)

test('a supplier bill prints the stored figures', () => {
  const s = shop()
  updateParty(s.db, 'supplier', { id: s.supplier, name: 'Ahmed', phone: '0300', openingBalancePaisa: rs(100_000) })
  add(s, 'supplier', s.item('A'), 20, 1200)
  pay(s, 'supplier', 74_000, 'out')
  const page = html(s, 'supplier', bill(s, 'supplier'))
  expect(totals(page)).toEqual(['This bill Rs. 24,000', 'Previous balance Rs. 100,000', 'Grand total Rs. 124,000',
    'Returns Rs. 0', 'Total paid Rs. 74,000', 'Remaining Rs. 50,000'])
  for (const text of ['Hamza Autos', 'Orient Plaza Hyderabad', '03003241123', 'Purchase bill <b>SB-000001</b>', 'Supplier: <b>Ahmed</b> (0300)',
    'Bearing', '1,200', '24,000', '<h2>Payments</h2>', 'Cash', 'Powered by R&#38;R Digital Solutions'])
    expect(page).toContain(text)
  expect(page).not.toContain('Returned goods')
})

test('a customer bill shows no cost, profit or note, and escapes typed text', () => {
  const s = shop()
  updateParty(s.db, 'customer', { id: s.customer, name: '<img src=x>', openingBalancePaisa: 0 })
  add(s, 'customer', s.item('A', 10, rs(137)), 3, 251, 'private note')
  const page = html(s, 'customer', bill(s, 'customer'))
  expect(page).toContain('&#60;img src=x&#62;')
  expect(page).not.toContain('<img')
  const printed = page.replace(settings.businessPhone, '')
  for (const secret of ['137', '411', '342', 'private note']) expect(printed).not.toContain(secret)
  expect(page).not.toMatch(/cost|profit/i)
  expect(totals(page)).toContain('Total paid not paid yet')
})

test('returns, cash given back and advances are shown as such', () => {
  const s = shop()
  const item = s.item('A', 10, rs(100))
  const sale = add(s, 'customer', item, 2, 500)
  pay(s, 'customer', 3000, 'in')
  pay(s, 'customer', 400, 'out')
  const line = listUnbilled(s.db, 'customer', s.customer).entries[0]!.lineId
  createSaleReturn(s.db, { saleId: sale, businessDate: D, refundCash: true, lines: [{ saleLineId: line, qty: 1 }] })
  const page = html(s, 'customer', bill(s, 'customer'))
  // 1,000 sold, 3,000 paid, 400 given back, 500 returned and handed back in cash
  expect(totals(page)).toEqual(['This bill Rs. 1,000', 'Previous balance Rs. 0', 'Grand total Rs. 1,000', 'Returns Rs. 0',
    'Total paid Rs. 3,000', 'Advance given back Rs. 400', 'Remaining Rs. 1,600 (advance)'])
  expect(page).toContain('Returned goods')
  expect(page).toContain('Cash given back: Rs. 500')
  expect(page).toContain('Cash (advance given back)')
})

test('a reprint does not change after later transactions', () => {
  const s = shop()
  const item = s.item('A', 10, rs(100))
  const sale = add(s, 'customer', item, 4, 150)
  pay(s, 'customer', 100, 'in')
  const id = bill(s, 'customer')
  const first = html(s, 'customer', id)

  const line = getBill(s.db, { type: 'customer', id }).entries[0]!.lineId
  createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: line, qty: 1 }] })
  add(s, 'customer', item, 1, 900)
  pay(s, 'customer', 50, 'in')
  expect(html(s, 'customer', id)).toBe(first)

  // The return waits for the next bill, and restoring that one leaves the first alone
  const second = bill(s, 'customer')
  expect(totals(html(s, 'customer', second))).toContain('Returns Rs. 150')
  restoreBill(s.db, { type: 'customer', id: second })
  expect(html(s, 'customer', id)).toBe(first)
})

test('restoring an earlier bill after a later one took its return starts the next bill from an advance', () => {
  const s = shop()
  const sale = add(s, 'customer', s.item('A', 10, rs(100)), 2, 1500)
  const first = bill(s, 'customer')
  const line = getBill(s.db, { type: 'customer', id: first }).entries[0]!.lineId
  createSaleReturn(s.db, { saleId: sale, businessDate: D, lines: [{ saleLineId: line, qty: 1 }] })
  bill(s, 'customer')
  restoreBill(s.db, { type: 'customer', id: first })
  expect(getBill(s.db, { type: 'customer', id: bill(s, 'customer') }))
    .toMatchObject({ previousPaisa: rs(-1500), totalPaisa: rs(1500), returnsPaisa: 0, remainingPaisa: rs(1500) })
})

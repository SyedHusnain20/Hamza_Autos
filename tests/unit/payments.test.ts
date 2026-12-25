import { expect, test } from 'vitest'
import { partyBalance, statement } from '../../src/main/services/ledger'
import { archiveParty } from '../../src/main/services/parties'
import { createPayment, listPayments, voidPayment } from '../../src/main/services/payments'
import { createSaleReturn } from '../../src/main/services/returns'
import { createSale } from '../../src/main/services/sales'
import { D, rs, shop } from '../helpers/shop'

const code = (c: string) => expect.objectContaining({ code: c })
const pay = (s: ReturnType<typeof shop>, direction: 'in' | 'out', amount: number) =>
  createPayment(s.db, { direction, partyType: 'customer', partyId: s.customer, amountPaisa: rs(amount), method: 'cash', businessDate: D })

test('a refund cannot exceed the advance, and an archived khata takes no payment', () => {
  const s = shop()
  pay(s, 'in', 1000)
  expect(() => pay(s, 'out', 1500)).toThrow(code('REFUND_TOO_MUCH'))
  pay(s, 'out', 1000)
  archiveParty(s.db, 'customer', s.customer, true)
  expect(() => pay(s, 'in', 1)).toThrow(code('ARCHIVED'))
})

test('voiding a payment restores an archived party with a balance', () => {
  const s = shop()
  const received = pay(s, 'in', 500)
  pay(s, 'out', 500)
  archiveParty(s.db, 'customer', s.customer, true)
  voidPayment(s.db, { id: received, reason: 'x' })
  expect(partyBalance(s.db, 'customer', s.customer)).toBe(rs(500))
  expect(s.db.prepare('SELECT archived FROM customers WHERE id = ?').pluck().get(s.customer)).toBe(0)
  expect(statement(s.db, 'customer', s.customer).closing).toBe(rs(500))
})

test("a sale return's refund cannot be voided on its own", () => {
  const s = shop(), a = s.item('A', 5, rs(10))
  const saleId = createSale(s.db, { customerId: s.customer, businessDate: D, lines: [{ itemId: a, qty: 1, unitPricePaisa: rs(100) }], receivedPaisa: rs(100) })
  const saleLineId = s.db.prepare('SELECT id FROM sale_lines').pluck().get() as number
  createSaleReturn(s.db, { saleId, businessDate: D, lines: [{ saleLineId, qty: 1 }], refundCash: true })
  const refund = listPayments(s.db, '').find((p) => p.ofReturn)!
  expect(() => voidPayment(s.db, { id: refund.id, reason: 'x' })).toThrow(code('REFUND_OF_RETURN'))
})

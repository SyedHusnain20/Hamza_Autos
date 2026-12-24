import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { documentVoidInput, saleInput } from '../../shared/schemas/documents'
import { businessDate } from '../../shared/time'
import { costOfPieces } from './costing'
import { all, nextDocNo, one, run, sum, write } from './db'
import { assertPosted, insertPayment, markVoided, netPaid } from './payments'
import { move, stockOf } from './stock'

export function createSale(db: Database, input: z.input<typeof saleInput>): number {
  const p = saleInput.parse(input)
  return write(db, () => {
    const customer = one<{ w: number }>(db, 'SELECT is_walk_in w FROM customers WHERE id = ?', p.customerId)
    const subtotal = p.lines.reduce((t, l) => safe(t + safe(l.qty * l.unitPricePaisa)), 0)
    if (p.discountPaisa > subtotal) throw new DomainError('DISCOUNT_TOO_LARGE')
    const total = subtotal - p.discountPaisa
    if (customer.w === 1 && p.receivedPaisa !== total) throw new DomainError('WALK_IN_MUST_PAY')

    const id = run(db, `INSERT INTO sales (doc_no, customer_id, business_date, subtotal_paisa, discount_paisa, total_paisa, cogs_paisa, note, created_at)
      VALUES (?,?,?,?,?,?,0,?,?)`, nextDocNo(db, 'sale'), p.customerId, p.businessDate, subtotal, p.discountPaisa, total, p.note ?? null, Date.now())
    let cogs = 0
    for (const l of p.lines) {
      // Read inside the transaction, so two lines or two drafts cannot oversell
      const s = stockOf(db, l.itemId)
      if (l.qty > s.q) throw new DomainError('OUT_OF_STOCK', `Only ${s.q} of ${s.label} in stock`)
      const cost = costOfPieces(s.v, s.q, l.qty)
      run(db, `INSERT INTO sale_lines (sale_id, item_id, label_snapshot, qty, unit_price_paisa, line_total_paisa, cogs_paisa)
        VALUES (?,?,?,?,?,?,?)`, id, l.itemId, s.label, l.qty, l.unitPricePaisa, l.qty * l.unitPricePaisa, cost)
      move(db, l.itemId, -l.qty, -cost, 'sale', 'sales', id)
      cogs = safe(cogs + cost)
    }
    run(db, 'UPDATE sales SET cogs_paisa = ? WHERE id = ?', cogs, id)
    if (p.receivedPaisa > 0) insertPayment(db, { direction: 'in', partyType: 'customer', partyId: p.customerId,
      amountPaisa: p.receivedPaisa, method: p.method, businessDate: p.businessDate, saleId: id })
    return id
  })
}

/** Returns must be voided first. Money received is refunded or kept as advance (D-31). */
export function voidSale(db: Database, input: z.input<typeof documentVoidInput>): void {
  const p = documentVoidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'sales', p.id)
    if (sum(db, `SELECT count(*) FROM sale_returns WHERE sale_id = ? AND status = 'posted'`, p.id)) throw new DomainError('SALE_HAS_RETURNS')
    const sale = one<{ customer: number; w: number }>(db,
      'SELECT s.customer_id customer, c.is_walk_in w FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.id = ?', p.id)
    const held = netPaid(db, 'sale_id', p.id)
    if (held > 0) {
      // Walk-in has no khata, so the money can only go back
      if (sale.w === 1 && p.payment === 'keep') throw new DomainError('WALK_IN_NO_PAYMENT')
      const action = sale.w === 1 ? 'refund' : p.payment
      if (action === undefined) throw new DomainError('SALE_HAS_PAYMENT', 'Choose to refund the money or keep it as advance')
      if (action === 'refund') insertPayment(db, { direction: 'out', partyType: 'customer', partyId: sale.customer,
        amountPaisa: held, method: p.refundMethod, businessDate: p.businessDate ?? businessDate(), saleId: p.id })
    }
    for (const l of all<{ item_id: number; qty: number; cogs_paisa: number }>(db, 'SELECT item_id, qty, cogs_paisa FROM sale_lines WHERE sale_id = ?', p.id))
      move(db, l.item_id, l.qty, l.cogs_paisa, 'sale_void', 'sales', p.id)
    markVoided(db, 'sales', p.id, p.reason)
  })
}

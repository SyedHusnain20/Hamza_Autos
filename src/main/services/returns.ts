import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { purchaseReturnInput, saleReturnInput, voidInput } from '../../shared/schemas/documents'
import { proportionalShare } from './costing'
import { assertEntryDate } from './dates'
import { all, nextDocNo, one, run, sum, write } from './db'
import { assertPosted, insertPayment, markVoided } from './payments'
import { move, takeOut } from './stock'

interface Line { item_id: number; qty: number; price: number; cogs: number; returned: number; returnedCogs: number }

export function createSaleReturn(db: Database, input: z.input<typeof saleReturnInput>): number {
  const p = saleReturnInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    const sale = one<{ customer: number; subtotal: number; total: number; status: string; w: number }>(db,
      `SELECT s.customer_id customer, s.subtotal_paisa subtotal, s.total_paisa total, s.status, c.is_walk_in w
       FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.id = ?`, p.saleId)
    if (sale.status === 'voided') throw new DomainError('ALREADY_VOIDED')
    const id = run(db, `INSERT INTO sale_returns (doc_no, sale_id, business_date, total_paisa, cogs_paisa, note, created_at)
      VALUES (?,?,?,0,0,?,?)`, nextDocNo(db, 'saleReturn'), p.saleId, p.businessDate, p.note ?? null, Date.now())

    // Bill-wide running totals, so returning everything refunds exactly the bill total
    let gross = sum(db, 'SELECT sum(returned_qty * unit_price_paisa) FROM sale_lines WHERE sale_id = ?', p.saleId)
    let refunded = sum(db, `SELECT sum(total_paisa) FROM sale_returns WHERE sale_id = ? AND status = 'posted'`, p.saleId)
    let total = 0
    let cogs = 0
    for (const r of p.lines) {
      const l = one<Line>(db, `SELECT item_id, qty, unit_price_paisa price, cogs_paisa cogs, returned_qty returned,
        returned_cogs_paisa returnedCogs FROM sale_lines WHERE id = ? AND sale_id = ?`, r.saleLineId, p.saleId)
      if (l.returned + r.qty > l.qty) throw new DomainError('RETURN_TOO_MANY')
      const value = proportionalShare(sale.total, sale.subtotal, gross, r.qty * l.price, refunded)
      const cost = proportionalShare(l.cogs, l.qty, l.returned, r.qty, l.returnedCogs)
      run(db, 'INSERT INTO sale_return_lines (sale_return_id, sale_line_id, item_id, qty, value_paisa, cogs_paisa) VALUES (?,?,?,?,?,?)',
        id, r.saleLineId, l.item_id, r.qty, value, cost)
      run(db, 'UPDATE sale_lines SET returned_qty = returned_qty + ?, returned_cogs_paisa = returned_cogs_paisa + ? WHERE id = ?',
        r.qty, cost, r.saleLineId)
      move(db, l.item_id, r.qty, cost, 'sale_return', 'sale_returns', id)
      gross += r.qty * l.price
      refunded += value
      total += value
      cogs += cost
    }
    run(db, 'UPDATE sale_returns SET total_paisa = ?, cogs_paisa = ? WHERE id = ?', total, cogs, id)
    // D-32: walk-in returns are always refunded in cash
    if ((p.refundCash || sale.w === 1) && total > 0) {
      const refund = insertPayment(db, { direction: 'out', partyType: 'customer', partyId: sale.customer,
        amountPaisa: total, method: 'cash', businessDate: p.businessDate, saleId: p.saleId })
      run(db, 'UPDATE payments SET sale_return_id = ? WHERE id = ?', id, refund)
    }
    return id
  })
}

/** Refused if the returned pieces are no longer in stock. Its cash refund is voided with it. */
export function voidSaleReturn(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'sale_returns', id)
    for (const l of all<{ sale_line_id: number; item_id: number; qty: number; cogs_paisa: number }>(db,
      'SELECT sale_line_id, item_id, qty, cogs_paisa FROM sale_return_lines WHERE sale_return_id = ?', id)) {
      takeOut(db, l.item_id, l.qty, l.cogs_paisa, 'sale_return_void', 'sale_returns', id)
      run(db, 'UPDATE sale_lines SET returned_qty = returned_qty - ?, returned_cogs_paisa = returned_cogs_paisa - ? WHERE id = ?',
        l.qty, l.cogs_paisa, l.sale_line_id)
    }
    for (const refund of all<{ id: number }>(db, `SELECT id FROM payments WHERE sale_return_id = ? AND status = 'posted'`, id))
      markVoided(db, 'payments', refund.id, reason)
    markVoided(db, 'sale_returns', id, reason)
  })
}

export function createPurchaseReturn(db: Database, input: z.input<typeof purchaseReturnInput>): number {
  const p = purchaseReturnInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    assertPosted(db, 'purchases', p.purchaseId)
    const id = run(db, `INSERT INTO purchase_returns (doc_no, purchase_id, business_date, total_paisa, note, created_at)
      VALUES (?,?,?,0,?,?)`, nextDocNo(db, 'purchaseReturn'), p.purchaseId, p.businessDate, p.note ?? null, Date.now())
    let total = 0
    for (const r of p.lines) {
      const l = one<{ item_id: number; qty: number; cost: number; returned: number }>(db,
        `SELECT item_id, qty, unit_cost_paisa cost, returned_qty returned FROM purchase_lines WHERE id = ? AND purchase_id = ?`,
        r.purchaseLineId, p.purchaseId)
      if (l.returned + r.qty > l.qty) throw new DomainError('RETURN_TOO_MANY')
      const value = r.qty * l.cost
      run(db, `INSERT INTO purchase_return_lines (purchase_return_id, purchase_line_id, item_id, qty, unit_cost_paisa, value_paisa)
        VALUES (?,?,?,?,?,?)`, id, r.purchaseLineId, l.item_id, r.qty, l.cost, value)
      run(db, 'UPDATE purchase_lines SET returned_qty = returned_qty + ? WHERE id = ?', r.qty, r.purchaseLineId)
      takeOut(db, l.item_id, r.qty, value, 'purchase_return', 'purchase_returns', id)
      total = safe(total + value)
    }
    run(db, 'UPDATE purchase_returns SET total_paisa = ? WHERE id = ?', total, id)
    return id
  })
}

export function voidPurchaseReturn(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'purchase_returns', id)
    // Put back exactly the value the return removed, which may be less than its price
    for (const m of all<{ item_id: number; qty: number; value: number }>(db, `SELECT item_id, qty_delta qty, value_delta_paisa value
      FROM stock_movements WHERE movement_type = 'purchase_return' AND ref_id = ?`, id))
      move(db, m.item_id, -m.qty, -m.value, 'purchase_return_void', 'purchase_returns', id)
    for (const l of all<{ line: number; qty: number }>(db,
      'SELECT purchase_line_id line, qty FROM purchase_return_lines WHERE purchase_return_id = ?', id))
      run(db, 'UPDATE purchase_lines SET returned_qty = returned_qty - ? WHERE id = ?', l.qty, l.line)
    markVoided(db, 'purchase_returns', id, reason)
  })
}

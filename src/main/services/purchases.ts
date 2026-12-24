import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { businessDate } from '../../shared/time'
import { documentVoidInput, purchaseInput } from '../../shared/schemas/documents'
import { all, nextDocNo, one, run, sum, write } from './db'
import { assertPosted, insertPayment, markVoided, netPaid } from './payments'
import { move, stockOf, takeOut } from './stock'

export function createPurchase(db: Database, input: z.input<typeof purchaseInput>): number {
  const p = purchaseInput.parse(input)
  return write(db, () => {
    one(db, 'SELECT id FROM suppliers WHERE id = ?', p.supplierId)
    const total = p.lines.reduce((t, l) => safe(t + safe(l.qty * l.unitCostPaisa)), 0)
    const id = run(db, `INSERT INTO purchases (doc_no, supplier_id, business_date, supplier_invoice_no, total_paisa, note, created_at)
      VALUES (?,?,?,?,?,?,?)`, nextDocNo(db, 'purchase'), p.supplierId, p.businessDate, p.supplierInvoiceNo ?? null, total, p.note ?? null, Date.now())
    for (const l of p.lines) {
      const value = l.qty * l.unitCostPaisa
      run(db, `INSERT INTO purchase_lines (purchase_id, item_id, label_snapshot, qty, unit_cost_paisa, line_total_paisa)
        VALUES (?,?,?,?,?,?)`, id, l.itemId, stockOf(db, l.itemId).label, l.qty, l.unitCostPaisa, value)
      move(db, l.itemId, l.qty, value, 'purchase', 'purchases', id)
    }
    if (p.paidPaisa > 0) insertPayment(db, { direction: 'out', partyType: 'supplier', partyId: p.supplierId,
      amountPaisa: p.paidPaisa, method: p.method, businessDate: p.businessDate, purchaseId: id })
    return id
  })
}

/** Same rules as a sale void: returns first, then refund or keep the money paid. */
export function voidPurchase(db: Database, input: z.input<typeof documentVoidInput>): void {
  const p = documentVoidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'purchases', p.id)
    if (sum(db, `SELECT count(*) FROM purchase_returns WHERE purchase_id = ? AND status = 'posted'`, p.id))
      throw new DomainError('PURCHASE_HAS_RETURNS')
    const supplier = one<{ s: number }>(db, 'SELECT supplier_id s FROM purchases WHERE id = ?', p.id).s
    const held = netPaid(db, 'purchase_id', p.id)
    if (held > 0) {
      if (p.payment === undefined) throw new DomainError('PURCHASE_HAS_PAYMENT', 'Choose a refund or keep the money as advance')
      if (p.payment === 'refund') insertPayment(db, { direction: 'in', partyType: 'supplier', partyId: supplier,
        amountPaisa: held, method: p.refundMethod, businessDate: p.businessDate ?? businessDate(), purchaseId: p.id })
    }
    for (const l of all<{ item_id: number; qty: number; line_total_paisa: number }>(db,
      'SELECT item_id, qty, line_total_paisa FROM purchase_lines WHERE purchase_id = ?', p.id))
      takeOut(db, l.item_id, l.qty, l.line_total_paisa, 'purchase_void', 'purchases', p.id)
    markVoided(db, 'purchases', p.id, p.reason)
  })
}

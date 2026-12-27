import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { businessDate } from '../../shared/time'
import type { PurchaseDetail, PurchaseFilter, PurchaseRow } from '../../shared/purchases'
import { documentVoidInput, purchaseInput } from '../../shared/schemas/documents'
import { assertEntryDate } from './dates'
import { all, nextDocNo, one, run, sum, write } from './db'
import { partyBalance } from './ledger'
import { assertNotBilled, assertPosted, insertPayment, markVoided, netPaid } from './payments'
import { move, stockOf, takeOut } from './stock'

export function createPurchase(db: Database, input: z.input<typeof purchaseInput>): number {
  const p = purchaseInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    if (one<{ a: number }>(db, 'SELECT archived a FROM suppliers WHERE id = ?', p.supplierId).a)
      throw new DomainError('ARCHIVED', 'This supplier is archived')
    const total = p.lines.reduce((t, l) => safe(t + safe(l.qty * l.unitCostPaisa)), 0)
    const id = run(db, `INSERT INTO purchases (doc_no, supplier_id, business_date, supplier_invoice_no, total_paisa, note, created_at)
      VALUES (?,?,?,?,?,?,?)`, nextDocNo(db, 'purchase'), p.supplierId, p.businessDate, p.supplierInvoiceNo ?? null, total, p.note ?? null, Date.now())
    for (const l of p.lines) {
      const value = l.qty * l.unitCostPaisa
      if (one<{ a: number }>(db, 'SELECT archived a FROM items WHERE id = ?', l.itemId).a)
        throw new DomainError('ARCHIVED', `${stockOf(db, l.itemId).label} is archived`)
      run(db, `INSERT INTO purchase_lines (purchase_id, item_id, label_snapshot, qty, unit_cost_paisa, line_total_paisa)
        VALUES (?,?,?,?,?,?)`, id, l.itemId, stockOf(db, l.itemId).label, l.qty, l.unitCostPaisa, value)
      move(db, l.itemId, l.qty, value, 'purchase', 'purchases', id)
    }
    if (p.paidPaisa > 0) insertPayment(db, { direction: 'out', partyType: 'supplier', partyId: p.supplierId,
      amountPaisa: p.paidPaisa, method: p.method, businessDate: p.businessDate, purchaseId: id })
    return id
  })
}

/**
 * Same rules as a sale void: returns first, then refund or keep the money paid.
 * Money paid above the purchase went against older dues (or became an advance), so it is never refunded.
 *
 * The stock value taken out is the line total, except for an edited entry (stock_paisa) or while one is being edited (removedPaisa).
 */
export function voidPurchase(db: Database, input: z.input<typeof documentVoidInput>, removedPaisa?: number): void {
  const p = documentVoidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'purchases', p.id)
    assertNotBilled(db, 'purchases', p.id)
    if (sum(db, `SELECT count(*) FROM purchase_returns WHERE purchase_id = ? AND status = 'posted'`, p.id))
      throw new DomainError('PURCHASE_HAS_RETURNS')
    const { supplier, total, stands } = one<{ supplier: number; total: number; stands: number | null }>(db,
      'SELECT supplier_id supplier, total_paisa total, stock_paisa stands FROM purchases WHERE id = ?', p.id)
    const held = netPaid(db, 'purchase_id', p.id)
    if (held > 0 && total > 0) {
      if (p.payment === undefined) throw new DomainError('PURCHASE_HAS_PAYMENT', 'Choose a refund or keep the money as advance')
      if (p.payment === 'refund') insertPayment(db, { direction: 'in', partyType: 'supplier', partyId: supplier,
        amountPaisa: Math.min(held, total), method: p.refundMethod, businessDate: p.businessDate ?? businessDate(), purchaseId: p.id })
    }
    for (const l of all<{ item_id: number; qty: number; line_total_paisa: number }>(db,
      'SELECT item_id, qty, line_total_paisa FROM purchase_lines WHERE purchase_id = ?', p.id))
      takeOut(db, l.item_id, l.qty, removedPaisa ?? stands ?? l.line_total_paisa, 'purchase_void', 'purchases', p.id)
    markVoided(db, 'purchases', p.id, p.reason)
    // An archived supplier who now has a balance must show up in the list again
    if (partyBalance(db, 'supplier', supplier) !== 0) run(db, 'UPDATE suppliers SET archived = 0 WHERE id = ?', supplier)
  })
}

type Raw = Omit<PurchaseRow, 'voided'> & { status: string }
const SELECT = `SELECT p.id, p.doc_no docNo, p.business_date date, s.name supplier, coalesce(p.supplier_invoice_no, '') invoiceNo,
  p.total_paisa totalPaisa, coalesce((SELECT sum(CASE direction WHEN 'out' THEN amount_paisa ELSE -amount_paisa END)
    FROM payments WHERE purchase_id = p.id AND status = 'posted'), 0) paidPaisa, p.status`
const FROM = 'FROM purchases p JOIN suppliers s ON s.id = p.supplier_id'
const toRow = <T extends Raw>({ status, ...r }: T) => ({ ...r, voided: status === 'voided' })

export function listPurchases(db: Database, f: PurchaseFilter): PurchaseRow[] {
  const where = ['p.business_date BETWEEN ? AND ?']
  const args: unknown[] = [f.from ?? '0000-01-01', f.to ?? '9999-12-31']
  if (f.supplierId) { where.push('p.supplier_id = ?'); args.push(f.supplierId) }
  // Every word must be in the number, invoice number, note, supplier or one of the items
  for (const word of f.text.toLowerCase().split(/\s+/).filter(Boolean)) {
    where.push(`instr(lower(p.doc_no || ' ' || coalesce(p.supplier_invoice_no, '') || ' ' || coalesce(p.note, '') || ' ' || s.name || ' ' ||
      (SELECT group_concat(label_snapshot, ' ') FROM purchase_lines WHERE purchase_id = p.id)), ?) > 0`)
    args.push(word)
  }
  return all<Raw>(db, `${SELECT} ${FROM} WHERE ${where.join(' AND ')} ORDER BY p.business_date DESC, p.id DESC LIMIT 500`, ...args).map(toRow)
}

export function getPurchase(db: Database, id: number): PurchaseDetail {
  const head = one<Raw & { note: string; voidReason: string }>(db,
    `${SELECT}, coalesce(p.note, '') note, coalesce(p.void_reason, '') voidReason ${FROM} WHERE p.id = ?`, id)
  const lines = all<PurchaseDetail['lines'][number]>(db, `SELECT id, label_snapshot label, qty, unit_cost_paisa unitCostPaisa,
    line_total_paisa totalPaisa, returned_qty returnedQty FROM purchase_lines WHERE purchase_id = ? ORDER BY id`, id)
  const returns = all<Omit<PurchaseDetail['returns'][number], 'voided'> & { voided: number }>(db, `SELECT r.id, r.doc_no docNo,
    r.business_date date, r.total_paisa totalPaisa, r.status = 'voided' voided, coalesce(r.void_reason, '') voidReason,
    (SELECT group_concat(x.qty || ' × ' || l.label_snapshot, ', ') FROM purchase_return_lines x
      JOIN purchase_lines l ON l.id = x.purchase_line_id WHERE x.purchase_return_id = r.id) items
    FROM purchase_returns r WHERE r.purchase_id = ? ORDER BY r.id`, id).map((r) => ({ ...r, voided: r.voided === 1 }))
  return { ...toRow(head), lines, returns }
}

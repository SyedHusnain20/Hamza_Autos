import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { paymentInput, voidInput } from '../../shared/schemas/documents'
import { assertEntryDate } from './dates'
import { partyBalance } from './ledger'
import type { PartyPayment, PartyType } from '../../shared/parties'
import { all, audit, nextDocNo, one, run, sum, write } from './db'

/** Inserts a payment. Callers must already be inside write(). */
export function insertPayment(db: Database, p: z.output<typeof paymentInput>): number {
  assertEntryDate(db, p.businessDate)
  const customer = p.partyType === 'customer' ? p.partyId : null
  const supplier = p.partyType === 'supplier' ? p.partyId : null
  return run(db, `INSERT INTO payments (doc_no, direction, customer_id, supplier_id, amount_paisa, method, business_date, sale_id, purchase_id, note, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, nextDocNo(db, p.direction === 'in' ? 'paymentIn' : 'paymentOut'), p.direction,
    customer, supplier, p.amountPaisa, p.method, p.businessDate, p.saleId ?? null, p.purchaseId ?? null, p.note ?? null, Date.now())
}

const isWalkIn = (db: Database, id: number) =>
  one<{ w: number }>(db, 'SELECT is_walk_in w FROM customers WHERE id = ?', id).w === 1

/** Marks a document voided. Callers must already be inside write(). */
export function markVoided(db: Database, table: string, id: number, reason: string) {
  run(db, `UPDATE ${table} SET status = 'voided', voided_at = ?, void_reason = ? WHERE id = ?`, Date.now(), reason, id)
  audit(db, 'void', table, id, reason)
}

export function assertPosted(db: Database, table: string, id: number) {
  if (one<{ status: string }>(db, `SELECT status FROM ${table} WHERE id = ?`, id).status === 'voided') throw new DomainError('ALREADY_VOIDED')
}

const BILLED = {
  sales: 'customer', sale_returns: 'customer', purchases: 'supplier', purchase_returns: 'supplier'
} as const

/** A row on a bill is locked until the bill is restored. */
export function assertNotBilled(db: Database, table: keyof typeof BILLED | 'payments', id: number) {
  const parties = table === 'payments' ? (['customer', 'supplier'] as const) : [BILLED[table]]
  for (const party of parties) {
    const billNo = db.prepare(`SELECT b.doc_no FROM ${table} x JOIN ${party}_bills b ON b.id = x.${party}_bill_id WHERE x.id = ?`)
      .pluck().get(id) as string | undefined
    if (billNo) throw new DomainError('ON_A_BILL', `This is on bill ${billNo}. Restore the bill first.`)
  }
}

/** Money still held against a sale (received less refunded) or a purchase (paid less refunded). */
export const netPaid = (db: Database, column: 'sale_id' | 'purchase_id', id: number) =>
  sum(db, `SELECT sum(CASE direction WHEN ? THEN amount_paisa ELSE -amount_paisa END) FROM payments
    WHERE ${column} = ? AND status = 'posted'`, column === 'sale_id' ? 'in' : 'out', id)

export function createPayment(db: Database, input: z.input<typeof paymentInput>): number {
  const p = paymentInput.parse(input)
  return write(db, () => {
    // Walk-in has no khata; its money moves only with a sale or a return
    if (p.partyType === 'customer' && isWalkIn(db, p.partyId)) throw new DomainError('WALK_IN_NO_PAYMENT')
    if (one<{ a: number }>(db, `SELECT archived a FROM ${p.partyType}s WHERE id = ?`, p.partyId).a) throw new DomainError('ARCHIVED', 'This khata is archived. Restore it first.')
    // A refund can only give back an advance
    const refund = p.direction === (p.partyType === 'customer' ? 'out' : 'in')
    if (refund && p.saleId === undefined && p.purchaseId === undefined && p.amountPaisa > -partyBalance(db, p.partyType, p.partyId))
      throw new DomainError('REFUND_TOO_MUCH', 'The refund is more than the advance held.')
    if (p.saleId !== undefined) {
      const s = one<{ c: number; status: string }>(db, 'SELECT customer_id c, status FROM sales WHERE id = ?', p.saleId)
      if (p.partyType !== 'customer' || s.c !== p.partyId || s.status !== 'posted') throw new DomainError('LINK_MISMATCH')
    }
    if (p.purchaseId !== undefined) {
      const s = one<{ s: number; status: string }>(db, 'SELECT supplier_id s, status FROM purchases WHERE id = ?', p.purchaseId)
      if (p.partyType !== 'supplier' || s.s !== p.partyId || s.status !== 'posted') throw new DomainError('LINK_MISMATCH')
    }
    const id = insertPayment(db, p)
    // Entered on a profile, not with a sale or purchase: it waits there to be billed
    if (p.saleId === undefined && p.purchaseId === undefined) run(db, 'UPDATE payments SET on_khata = 1 WHERE id = ?', id)
    return id
  })
}

export function voidPayment(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    const p = one<{ status: string; c: number | null; s: number | null; r: number | null }>(db, 'SELECT status, customer_id c, supplier_id s, sale_return_id r FROM payments WHERE id = ?', id)
    if (p.status === 'voided') throw new DomainError('ALREADY_VOIDED')
    if (p.c !== null && isWalkIn(db, p.c)) throw new DomainError('WALK_IN_NO_PAYMENT')
    if (p.r !== null) throw new DomainError('REFUND_OF_RETURN', 'This refund belongs to a sale return. Void the return instead.')
    assertNotBilled(db, 'payments', id)
    markVoided(db, 'payments', id, reason)
    const [type, party] = p.c !== null ? ['customer', p.c] as const : ['supplier', p.s!] as const
    // Money must never sit on a hidden record
    if (partyBalance(db, type, party) !== 0) run(db, `UPDATE ${type}s SET archived = 0 WHERE id = ?`, party)
  })
}

/** One party's payments, newest first. Deleted (voided) ones are left to the day book. */
export function partyPayments(db: Database, type: PartyType, partyId: number): PartyPayment[] {
  return all<Omit<PartyPayment, 'ofReturn'> & { ofReturn: number }>(db, `SELECT p.id, p.doc_no docNo, p.business_date date,
    p.direction, p.amount_paisa amountPaisa, p.method, coalesce(p.note, '') note,
    coalesce(sa.doc_no, pu.doc_no, '') source, p.sale_return_id IS NOT NULL ofReturn
    FROM payments p LEFT JOIN sales sa ON sa.id = p.sale_id LEFT JOIN purchases pu ON pu.id = p.purchase_id
    WHERE p.${type}_id = ? AND p.status = 'posted' ORDER BY p.business_date DESC, p.id DESC`, partyId)
    .map((r) => ({ ...r, ofReturn: r.ofReturn === 1 }))
}

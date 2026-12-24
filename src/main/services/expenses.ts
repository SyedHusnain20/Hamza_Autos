import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { expenseInput, voidInput } from '../../shared/schemas/documents'
import { audit, nextDocNo, one, run, write } from './db'

export function createExpense(db: Database, input: z.input<typeof expenseInput>): number {
  const p = expenseInput.parse(input)
  return write(db, () => run(db, `INSERT INTO expenses (doc_no, category_id, amount_paisa, method, business_date, note, created_at)
    VALUES (?,?,?,?,?,?,?)`, nextDocNo(db, 'expense'), p.categoryId, p.amountPaisa, p.method, p.businessDate, p.note ?? null, Date.now()))
}

export function voidExpense(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    if (one<{ status: string }>(db, 'SELECT status FROM expenses WHERE id = ?', id).status === 'voided') throw new DomainError('ALREADY_VOIDED')
    run(db, `UPDATE expenses SET status = 'voided', voided_at = ?, void_reason = ? WHERE id = ?`, Date.now(), reason, id)
    audit(db, 'void', 'expenses', id, reason)
  })
}

import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import type { ExpenseCategory, ExpenseFilter, ExpenseRow } from '../../shared/ledger'
import { expenseInput, voidInput } from '../../shared/schemas/documents'
import { assertEntryDate } from './dates'
import { all, nextDocNo, one, run, write } from './db'
import { unique } from './masters'
import { assertPosted, markVoided } from './payments'

export function createExpense(db: Database, input: z.input<typeof expenseInput>): number {
  const p = expenseInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    const category = one<{ name: string; a: number }>(db, 'SELECT name, archived a FROM expense_categories WHERE id = ?', p.categoryId)
    if (category.a) throw new DomainError('ARCHIVED', `The category ${category.name} is archived. Restore it first.`)
    return run(db, `INSERT INTO expenses (doc_no, category_id, amount_paisa, method, business_date, note, created_at)
      VALUES (?,?,?,?,?,?,?)`, nextDocNo(db, 'expense'), p.categoryId, p.amountPaisa, p.method, p.businessDate, p.note ?? null, Date.now())
  })
}

export function voidExpense(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'expenses', id)
    markVoided(db, 'expenses', id, reason)
  })
}

export function listExpenses(db: Database, f: ExpenseFilter): ExpenseRow[] {
  return all<Omit<ExpenseRow, 'voided'> & { voided: number }>(db, `SELECT e.id, e.doc_no docNo, e.business_date date, c.name category,
    e.amount_paisa amountPaisa, e.method, coalesce(e.note, '') note, e.status = 'voided' voided
    FROM expenses e JOIN expense_categories c ON c.id = e.category_id
    WHERE e.business_date BETWEEN ? AND ? AND instr(lower(e.doc_no || ' ' || c.name || ' ' || coalesce(e.note, '')), ?) > 0
    ORDER BY e.business_date DESC, e.id DESC LIMIT 500`, f.from ?? '0000-01-01', f.to ?? '9999-12-31', f.text.trim().toLowerCase())
    .map((r) => ({ ...r, voided: r.voided === 1 }))
}

// The categories table has no created_at, so it has its own functions rather than joining the masters
export const listCategories = (db: Database): ExpenseCategory[] =>
  all<Omit<ExpenseCategory, 'archived'> & { archived: number }>(db,
    'SELECT id, name, archived FROM expense_categories ORDER BY name COLLATE NOCASE')
    .map((c) => ({ ...c, archived: c.archived === 1 }))

export function createCategory(db: Database, name: string): number {
  return unique('NAME_DUPLICATE', () => run(db, 'INSERT INTO expense_categories (name) VALUES (?)', name.trim().replace(/\s+/g, ' ')))
}

export function renameCategory(db: Database, id: number, name: string): void {
  unique('NAME_DUPLICATE', () => {
    one(db, 'SELECT id FROM expense_categories WHERE id = ?', id)
    run(db, 'UPDATE expense_categories SET name = ? WHERE id = ?', name.trim().replace(/\s+/g, ' '), id)
  })
}

export function archiveCategory(db: Database, id: number, archived: boolean): void {
  one(db, 'SELECT id FROM expense_categories WHERE id = ?', id)
  run(db, 'UPDATE expense_categories SET archived = ? WHERE id = ?', archived ? 1 : 0, id)
}

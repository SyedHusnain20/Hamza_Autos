import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import type { MoveRow } from '../../shared/ledger'
import { moneyMoveInput, voidInput } from '../../shared/schemas/documents'
import { assertEntryDate } from './dates'
import { all, nextDocNo, run, write } from './db'
import { assertPosted, markVoided } from './payments'

export function createMove(db: Database, input: z.input<typeof moneyMoveInput>): number {
  const p = moneyMoveInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    return run(db, `INSERT INTO money_moves (doc_no, kind, from_method, to_method, amount_paisa, business_date, note, created_at)
      VALUES (?,?,?,?,?,?,?,?)`, nextDocNo(db, 'moneyMove'), p.kind, p.fromMethod ?? null, p.toMethod ?? null,
      p.amountPaisa, p.businessDate, p.note ?? null, Date.now())
  })
}

export function voidMove(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'money_moves', id)
    markVoided(db, 'money_moves', id, reason)
  })
}

/** Newest first, voided ones included and flagged. */
export function listMoves(db: Database, from = '0000-01-01', to = '9999-12-31'): MoveRow[] {
  return all<Omit<MoveRow, 'voided'> & { voided: number }>(db, `SELECT id, doc_no docNo, business_date date, kind,
    from_method "from", to_method "to", amount_paisa amountPaisa, coalesce(note, '') note, status = 'voided' voided
    FROM money_moves WHERE business_date BETWEEN ? AND ? ORDER BY business_date DESC, id DESC LIMIT 500`, from, to)
    .map((r) => ({ ...r, voided: r.voided === 1 }))
}

import type { Database } from 'better-sqlite3'
import { DomainError } from '../../shared/errors'

export type Row = Record<string, unknown>

export function one<T = Row>(db: Database, sql: string, ...args: unknown[]): T {
  const row = db.prepare(sql).get(...args)
  if (row === undefined) throw new DomainError('NOT_FOUND')
  return row as T
}
export const all = <T = Row>(db: Database, sql: string, ...args: unknown[]) => db.prepare(sql).all(...args) as T[]
export const run = (db: Database, sql: string, ...args: unknown[]) => Number(db.prepare(sql).run(...args).lastInsertRowid)
/** First column of the first row, as a number (0 when empty). */
export const sum = (db: Database, sql: string, ...args: unknown[]) => Number(db.prepare(sql).pluck().get(...args) ?? 0)
/** Every write goes through here: one transaction, rolled back on any error. */
export const write = <T>(db: Database, fn: () => T): T => db.transaction(fn).immediate()

const PREFIX = { sale: 'SL', purchase: 'PU', paymentIn: 'RC', paymentOut: 'PV', saleReturn: 'SR', purchaseReturn: 'PR', expense: 'EX', adjustment: 'AD', customerBill: 'CB', supplierBill: 'SB' } as const

/** Call only inside write(), so a failed save does not use up a number. */
export function nextDocNo(db: Database, kind: keyof typeof PREFIX): string {
  const n = sum(db, `INSERT INTO counters (name, next_value) VALUES (?, 2)
    ON CONFLICT(name) DO UPDATE SET next_value = next_value + 1 RETURNING next_value - 1`, kind)
  return `${PREFIX[kind]}-${String(n).padStart(6, '0')}`
}

export function audit(db: Database, action: string, entity: string, entityId: number | null, details: string) {
  run(db, 'INSERT INTO audit_log (at, action, entity, entity_id, details) VALUES (?,?,?,?,?)', Date.now(), action, entity, entityId, details)
}

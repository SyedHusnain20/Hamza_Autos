import type { Database } from 'better-sqlite3'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { one, run } from './db'

export type MovementType = 'opening' | 'purchase' | 'sale' | 'sale_void' | 'sale_return' | 'adjustment'
  | 'purchase_void' | 'purchase_return' | 'purchase_return_void' | 'sale_return_void' | 'adjustment_void'

export const stockOf = (db: Database, itemId: number) =>
  one<{ q: number; v: number; label: string }>(db, `SELECT i.qty_on_hand q, i.stock_value_paisa v,
    n.name || ' - ' || c.name || ' - ' || i.code label FROM items i
    JOIN item_names n ON n.id = i.name_id JOIN companies c ON c.id = i.company_id WHERE i.id = ?`, itemId)

/** The only place that changes an item's quantity or value. */
export function move(db: Database, itemId: number, qty: number, value: number, type: MovementType, table: string, refId: number) {
  const s = stockOf(db, itemId)
  const q = s.q + qty
  if (q < 0) throw new DomainError('OUT_OF_STOCK', `Only ${s.q} of ${s.label} in stock`)
  run(db, 'UPDATE items SET qty_on_hand = ?, stock_value_paisa = ?, updated_at = ? WHERE id = ?',
    q, safe(s.v + value), Date.now(), itemId)
  run(db, `INSERT INTO stock_movements (item_id, movement_type, qty_delta, value_delta_paisa, ref_table, ref_id, created_at)
    VALUES (?,?,?,?,?,?,?)`, itemId, type, qty, value, table, refId, Date.now())
}

/**
 * Removes stock while reversing an entry (section 4.2): value drops by the entry's own amount,
 * stops at zero, and is zero when no pieces remain. No difference is booked to profit and loss.
 */
export function takeOut(db: Database, itemId: number, qty: number, amount: number, type: MovementType, table: string, refId: number) {
  const s = stockOf(db, itemId)
  if (qty > s.q) throw new DomainError('VOID_WOULD_GO_NEGATIVE', `Only ${s.q} of ${s.label} in stock`)
  move(db, itemId, -qty, -(qty === s.q ? s.v : Math.min(s.v, amount)), type, table, refId)
}

import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { adjustmentInput, voidInput } from '../../shared/schemas/documents'
import { averageCost, costOfPieces } from './costing'
import { assertPosted, markVoided } from './payments'
import { nextDocNo, one, run, write } from './db'
import { move, stockOf, takeOut } from './stock'

export function createAdjustment(db: Database, input: z.input<typeof adjustmentInput>): number {
  const p = adjustmentInput.parse(input)
  return write(db, () => {
    const s = stockOf(db, p.itemId)
    let value: number
    if (p.qtyDelta < 0) {
      if (-p.qtyDelta > s.q) throw new DomainError('OUT_OF_STOCK', `Only ${s.q} of ${s.label} in stock`)
      value = -costOfPieces(s.v, s.q, -p.qtyDelta)
    } else {
      if (s.q === 0 && p.unitCostPaisa === undefined) throw new DomainError('UNIT_COST_REQUIRED')
      value = safe(p.qtyDelta * (p.unitCostPaisa ?? averageCost(s.v, s.q)))
    }
    const id = run(db, `INSERT INTO stock_adjustments (doc_no, item_id, qty_delta, value_delta_paisa, reason, note, business_date, created_at)
      VALUES (?,?,?,?,?,?,?,?)`, nextDocNo(db, 'adjustment'), p.itemId, p.qtyDelta, value, p.reason, p.note ?? null, p.businessDate, Date.now())
    move(db, p.itemId, p.qtyDelta, value, 'adjustment', 'stock_adjustments', id)
    return id
  })
}

export function voidAdjustment(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'stock_adjustments', id)
    const x = one<{ item: number; qty: number; value: number }>(db,
      'SELECT item_id item, qty_delta qty, value_delta_paisa value FROM stock_adjustments WHERE id = ?', id)
    if (x.qty > 0) takeOut(db, x.item, x.qty, x.value, 'adjustment_void', 'stock_adjustments', id)
    else move(db, x.item, -x.qty, -x.value, 'adjustment_void', 'stock_adjustments', id)
    markVoided(db, 'stock_adjustments', id, reason)
  })
}

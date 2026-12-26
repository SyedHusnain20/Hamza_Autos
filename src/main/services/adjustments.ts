import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { mulDivRound, safe } from '../../shared/money'
import type { AdjustmentFilter, AdjustmentRow } from '../../shared/items'
import { adjustmentInput, voidInput } from '../../shared/schemas/documents'
import { averageCost, costOfPieces } from './costing'
import { assertPosted, markVoided } from './payments'
import { assertEntryDate } from './dates'
import { all, nextDocNo, one, run, sum, write } from './db'
import { move, stockOf, takeOut } from './stock'

export function createAdjustment(db: Database, input: z.input<typeof adjustmentInput>): number {
  const p = adjustmentInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    const s = stockOf(db, p.itemId)
    if (one<{ a: number }>(db, 'SELECT archived a FROM items WHERE id = ?', p.itemId).a)
      throw new DomainError('ARCHIVED', `${s.label} is archived. Restore it first.`)
    let value: number
    if (p.reason === 'opening_mistake') {
      value = openingFix(db, p.itemId, p.qtyDelta, s, p.unitCostPaisa)
    } else if (p.qtyDelta < 0) {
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

/** Corrects a mistyped opening quantity at the opening cost. Never counts as profit or loss. */
function openingFix(db: Database, itemId: number, delta: number, s: { q: number; v: number; label: string }, typedCost?: number) {
  const [opening] = all<{ q: number; v: number }>(db,
    `SELECT qty_delta q, value_delta_paisa v FROM stock_movements WHERE item_id = ? AND movement_type = 'opening'`, itemId)
  const unit = opening ? mulDivRound(opening.v, 1, opening.q) : typedCost
  if (delta > 0) {
    if (unit === undefined) throw new DomainError('UNIT_COST_REQUIRED')
    return safe(delta * unit)
  }
  const entered = (opening?.q ?? 0) + sum(db,
    `SELECT sum(qty_delta) FROM stock_adjustments WHERE item_id = ? AND reason = 'opening_mistake' AND status = 'posted'`, itemId)
  if (-delta > entered) throw new DomainError('OPENING_TOO_MANY', `The opening entry of ${s.label} has only ${entered} pieces to remove`)
  if (-delta > s.q) throw new DomainError('OUT_OF_STOCK', `Only ${s.q} of ${s.label} in stock`)
  // Same rule as reversing any entry: its own amount, stopping at zero, everything when no pieces remain
  return -(-delta === s.q ? s.v : Math.min(s.v, safe(-delta * (unit ?? 0))))
}

export function voidAdjustment(db: Database, input: z.input<typeof voidInput>): void {
  const { id, reason } = voidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'stock_adjustments', id)
    const x = one<{ item: number; qty: number; value: number }>(db,
      'SELECT item_id item, qty_delta qty, value_delta_paisa value FROM stock_adjustments WHERE id = ?', id)
    if (x.qty > 0) takeOut(db, x.item, x.qty, x.value, 'adjustment_void', 'stock_adjustments', id)
    else move(db, x.item, -x.qty, -x.value, 'adjustment_void', 'stock_adjustments', id)
    if (x.qty < 0) run(db, 'UPDATE items SET archived = 0 WHERE id = ?', x.item)
    markVoided(db, 'stock_adjustments', id, reason)
  })
}

export function listAdjustments(db: Database, f: AdjustmentFilter): AdjustmentRow[] {
  return all<Omit<AdjustmentRow, 'voided'> & { voided: number }>(db, `SELECT a.id, a.doc_no docNo, a.business_date date,
    a.item_id itemId, n.name, co.name company, i.code, a.qty_delta qty, a.value_delta_paisa valuePaisa, a.reason,
    coalesce(a.note, '') note, a.status = 'voided' voided, coalesce(a.void_reason, '') voidReason
    FROM stock_adjustments a JOIN items i ON i.id = a.item_id JOIN item_names n ON n.id = i.name_id
    JOIN companies co ON co.id = i.company_id
    WHERE a.business_date BETWEEN ? AND ? AND (? = '' OR a.reason = ?)
      AND instr(lower(a.doc_no || ' ' || i.search_text || ' ' || coalesce(a.note, '')), ?) > 0
    ORDER BY a.business_date DESC, a.id DESC LIMIT 500`,
    f.from ?? '0000-01-01', f.to ?? '9999-12-31', f.reason ?? '', f.reason ?? '', f.text.trim().toLowerCase())
    .map((r) => ({ ...r, voided: r.voided === 1 }))
}
